import { randomBytes, randomInt } from "node:crypto";
import { Redis } from "@upstash/redis";
import {
  getPiece,
  PIECES,
  resolveBattle,
  type BattleResult,
  type PieceId,
  type PublicBattleResult,
} from "../src/game.js";
import type { ApiResponse } from "./http.js";

export const ROOM_TTL_SECONDS = 60 * 60 * 24;
const CODE_CHARACTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface Player {
  name: string;
  token: string;
  discarded: Partial<Record<PieceId, number>>;
  pendingPiece: PieceId | null;
}

export interface GameRoom {
  code: string;
  status: "waiting" | "playing" | "finished";
  round: number;
  turn: 0 | 1;
  players: [Player | null, Player | null];
  history: BattleResult[];
}

function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error("Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
  }
  return new Redis({ url, token });
}

export function normalizeName(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "Enter a player name.");
  }
  const name = value.trim().slice(0, 24);
  if (!name) {
    throw new ApiError(400, "Enter a player name.");
  }
  return name;
}

export function normalizeCode(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "Enter a lobby code.");
  }
  const code = value.trim().toUpperCase();
  if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) {
    throw new ApiError(400, "Lobby codes are six characters long.");
  }
  return code;
}

export function getBearerToken(header: string | string[] | undefined): string {
  if (typeof header !== "string" || !header.startsWith("Bearer ")) {
    throw new ApiError(401, "Reconnect to this lobby before playing.");
  }
  return header.slice("Bearer ".length);
}

export function sendError(res: ApiResponse, error: unknown) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error(error);
  return res.status(500).json({ error: "The lobby service encountered an error." });
}

function newToken() {
  return randomBytes(32).toString("base64url");
}

function newCode() {
  return Array.from(
    { length: 6 },
    () => CODE_CHARACTERS[randomInt(CODE_CHARACTERS.length)],
  ).join("");
}

function newPlayer(name: string, token: string): Player {
  return { name, token, discarded: {}, pendingPiece: null };
}

export async function createGameRoom(name: string) {
  const redis = getRedis();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newCode();
    const token = newToken();
    const room: GameRoom = {
      code,
      status: "waiting",
      round: 1,
      turn: 0,
      players: [newPlayer(name, token), null],
      history: [],
    };
    const created = await redis.set(`room:${code}`, room, { ex: ROOM_TTL_SECONDS, nx: true });
    if (created === "OK") {
      return { room, token };
    }
  }
  throw new ApiError(503, "Unable to create a lobby. Please try again.");
}

async function acquireRoom(code: string) {
  const redis = getRedis();
  const lockToken = newToken();
  const locked = await redis.set(`room-lock:${code}`, lockToken, { ex: 10, nx: true });
  if (locked !== "OK") {
    throw new ApiError(409, "This lobby is busy. Please retry.");
  }

  let room: GameRoom | null;
  try {
    room = await redis.get<GameRoom>(`room:${code}`);
    if (!room) {
      throw new ApiError(404, "Lobby not found or expired.");
    }
  } catch (error) {
    await releaseRoomLock(redis, code, lockToken);
    throw error;
  }

  return {
    room,
    save: async () => {
      await redis.set(`room:${code}`, room, { ex: ROOM_TTL_SECONDS });
    },
    release: () => releaseRoomLock(redis, code, lockToken),
  };
}

async function releaseRoomLock(redis: Redis, code: string, lockToken: string) {
  await redis.eval(
    `if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) else return 0 end`,
    [`room-lock:${code}`],
    [lockToken],
  );
}

export function getPlayerIndex(room: GameRoom, token: string): 0 | 1 {
  const index = room.players.findIndex((player) => player?.token === token);
  if (index < 0) {
    throw new ApiError(401, "This device is not connected to the lobby.");
  }
  return index as 0 | 1;
}

function getTurn(room: GameRoom): 0 | 1 {
  return room.turn === 1 ? 1 : 0;
}

export function nextPlayerTurn(playerIndex: 0 | 1): 0 | 1 {
  return playerIndex === 0 ? 1 : 0;
}

export function canJoinRoom(room: Pick<GameRoom, "status" | "players">): boolean {
  return room.status === "waiting" && room.players[0] !== null && room.players[1] === null;
}

export function toPublicRoom(room: GameRoom, playerIndex: 0 | 1) {
  const players: [PublicPlayer | null, PublicPlayer | null] = [
    room.players[0]
      ? {
          name: room.players[0].name,
          discarded: playerIndex === 0 ? room.players[0].discarded : {},
          submitted: room.players[0].pendingPiece !== null,
          lockedPiece: playerIndex === 0 ? room.players[0].pendingPiece : null,
        }
      : null,
    room.players[1]
      ? {
          name: room.players[1].name,
          discarded: playerIndex === 1 ? room.players[1].discarded : {},
          submitted: room.players[1].pendingPiece !== null,
          lockedPiece: playerIndex === 1 ? room.players[1].pendingPiece : null,
        }
      : null,
  ];
  const history: PublicBattleResult[] = room.history.map((battle) => ({
    round: battle.round,
    pieces: [
      playerIndex === 0 ? battle.pieces[0] : null,
      playerIndex === 1 ? battle.pieces[1] : null,
    ],
    winner: battle.winner,
  }));
  return {
    code: room.code,
    status: room.status,
    round: room.round,
    turn: getTurn(room),
    players,
    playerIndex,
    history,
  };
}

interface PublicPlayer {
  name: string;
  discarded: Partial<Record<PieceId, number>>;
  submitted: boolean;
  lockedPiece: PieceId | null;
}

export async function joinGameRoom(code: string, name: string) {
  const locked = await acquireRoom(code);
  try {
    if (!canJoinRoom(locked.room)) {
      throw new ApiError(409, "This lobby already has two players or has started.");
    }
    const token = newToken();
    locked.room.players[1] = newPlayer(name, token);
    locked.room.status = "playing";
    await locked.save();
    return { room: toPublicRoom(locked.room, 1), token };
  } finally {
    await locked.release();
  }
}

export async function readGameRoom(code: string, token: string) {
  const room = await getRedis().get<GameRoom>(`room:${code}`);
  if (!room) {
    throw new ApiError(404, "Lobby not found or expired.");
  }
  const playerIndex = getPlayerIndex(room, token);
  return toPublicRoom(room, playerIndex);
}

export async function playPiece(code: string, token: string, rawPiece: unknown) {
  const pieceDefinition = typeof rawPiece === "string" ? getPiece(rawPiece) : undefined;
  if (!pieceDefinition) {
    throw new ApiError(400, "Choose a valid piece.");
  }
  const piece: PieceId = pieceDefinition.id;
  const locked = await acquireRoom(code);
  try {
    const playerIndex = getPlayerIndex(locked.room, token);
    if (locked.room.status !== "playing") {
      throw new ApiError(409, "Both players must join before submitting a piece.");
    }
    const player = locked.room.players[playerIndex];
    if (!player) {
      throw new ApiError(409, "Player is no longer in this lobby.");
    }
    if (player.pendingPiece) {
      throw new ApiError(409, "Your piece for this round is already locked in.");
    }
    const availableCount =
      pieceDefinition.count - (player.discarded[piece] ?? 0);
    if (availableCount < 1) {
      throw new ApiError(409, "That piece has already been discarded.");
    }
    player.pendingPiece = piece;

    const opponentIndex = nextPlayerTurn(playerIndex);
    const opponent = locked.room.players[opponentIndex];
    if (opponent?.pendingPiece) {
      const pieces: [PieceId, PieceId] =
        playerIndex === 0
          ? [player.pendingPiece, opponent.pendingPiece]
          : [opponent.pendingPiece, player.pendingPiece];
      const challenger = getTurn(locked.room);
      const defender = nextPlayerTurn(challenger);
      const challengeResult = resolveBattle(pieces[challenger], pieces[defender]);
      const winner =
        challengeResult === null ? null : challengeResult === 0 ? challenger : defender;
      locked.room.history.push({ round: locked.room.round, pieces, winner });

      const losingPlayers =
        winner === null ? [0, 1] : [winner === 0 ? 1 : 0];
      for (const losingIndex of losingPlayers) {
        const losingPlayer = locked.room.players[losingIndex];
        const lostPiece = pieces[losingIndex];
        if (!losingPlayer) {
          throw new ApiError(409, "A player left during this round.");
        }
        losingPlayer.discarded[lostPiece] = (losingPlayer.discarded[lostPiece] ?? 0) + 1;
      }

      if (losingPlayers.some((index) => pieces[index] === "flag")) {
        locked.room.status = "finished";
      } else {
        locked.room.round += 1;
      }
      locked.room.turn = nextPlayerTurn(challenger);
      player.pendingPiece = null;
      opponent.pendingPiece = null;
    }

    await locked.save();
    return toPublicRoom(locked.room, playerIndex);
  } finally {
    await locked.release();
  }
}

export function getArmyTotal() {
  return PIECES.reduce((total, piece) => total + piece.count, 0);
}
