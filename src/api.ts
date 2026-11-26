import type { PieceId, PublicBattleResult } from "./game";

export interface PublicPlayer {
  name: string;
  discarded: Partial<Record<PieceId, number>>;
  submitted: boolean;
  lockedPiece: PieceId | null;
}

export interface PublicRoom {
  code: string;
  status: "waiting" | "playing" | "finished";
  round: number;
  turn: 0 | 1;
  players: [PublicPlayer | null, PublicPlayer | null];
  playerIndex: 0 | 1;
  history: PublicBattleResult[];
}

interface ApiResponse {
  room: PublicRoom;
  token?: string;
}

async function request(
  path: string,
  method: "GET" | "POST",
  body?: Record<string, unknown>,
  token?: string,
): Promise<ApiResponse> {
  const response = await fetch(path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = (await response.json()) as ApiResponse & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

export function createRoom(name: string) {
  return request("/api/rooms", "POST", { name });
}

export function joinRoom(code: string, name: string) {
  return request("/api/room", "POST", { action: "join", code, name });
}

export function getRoom(code: string, token: string) {
  return request(`/api/room?code=${encodeURIComponent(code)}`, "GET", undefined, token);
}

export function submitPiece(code: string, token: string, piece: PieceId) {
  return request("/api/room", "POST", { action: "submit", code, piece }, token);
}
