import { describe, expect, it } from "vitest";
import { canJoinRoom, nextPlayerTurn, toPublicRoom, type GameRoom } from "../lib/server";

describe("public lobby state", () => {
  it("allows exactly one opponent to join a waiting lobby", () => {
    const waitingRoom: GameRoom = {
      code: "ABC234",
      status: "waiting",
      round: 1,
      turn: 0,
      players: [
        { name: "Red", token: "red-token", discarded: {}, pendingPiece: null },
        null,
      ],
      history: [],
    };
    const fullRoom: GameRoom = {
      ...waitingRoom,
      status: "playing",
      players: [
        waitingRoom.players[0],
        { name: "Blue", token: "blue-token", discarded: {}, pendingPiece: null },
      ],
    };

    expect(canJoinRoom(waitingRoom)).toBe(true);
    expect(canJoinRoom(fullRoom)).toBe(false);
  });

  it("reveals a locked piece only to its owner and never exposes session tokens", () => {
    const room: GameRoom = {
      code: "ABC234",
      status: "playing",
      round: 1,
      turn: 0,
      players: [
        { name: "Red", token: "red-private-token", discarded: {}, pendingPiece: "spy" },
        { name: "Blue", token: "blue-private-token", discarded: {}, pendingPiece: "general" },
      ],
      history: [],
    };

    const publicRoom = toPublicRoom(room, 0);
    const serialized = JSON.stringify(publicRoom);

    expect(publicRoom.players[0]?.submitted).toBe(true);
    expect(publicRoom.players[1]?.submitted).toBe(true);
    expect(publicRoom.players[0]?.lockedPiece).toBe("spy");
    expect(publicRoom.players[1]?.lockedPiece).toBeNull();
    expect(serialized).toContain("spy");
    expect(serialized).not.toContain("general");
    expect(serialized).not.toContain("private-token");

    const opponentView = toPublicRoom(room, 1);
    expect(opponentView.players[1]?.lockedPiece).toBe("general");
    expect(opponentView.players[0]?.lockedPiece).toBeNull();
    expect(JSON.stringify(opponentView)).not.toContain('"spy"');
  });

  it("only exposes each viewer's own discarded ranks in the arbiter log and inventory", () => {
    const room: GameRoom = {
      code: "ABC234",
      status: "playing",
      round: 2,
      turn: 1,
      players: [
        {
          name: "Red",
          token: "red-private-token",
          discarded: { spy: 1 },
          pendingPiece: null,
        },
        {
          name: "Blue",
          token: "blue-private-token",
          discarded: { general: 1 },
          pendingPiece: null,
        },
      ],
      history: [{ round: 1, pieces: ["spy", "general"], winner: 0 }],
    };

    const redView = toPublicRoom(room, 0);
    const blueView = toPublicRoom(room, 1);

    expect(redView.players[0]?.discarded).toEqual({ spy: 1 });
    expect(redView.players[1]?.discarded).toEqual({});
    expect(redView.history[0]?.pieces).toEqual(["spy", null]);
    expect(JSON.stringify(redView)).not.toContain("general");

    expect(blueView.players[1]?.discarded).toEqual({ general: 1 });
    expect(blueView.players[0]?.discarded).toEqual({});
    expect(blueView.history[0]?.pieces).toEqual([null, "general"]);
    expect(JSON.stringify(blueView)).not.toContain('"spy"');
  });

  it("publishes the current challenge lead", () => {
    const room: GameRoom = {
      code: "ABC234",
      status: "playing",
      round: 1,
      turn: 1,
      players: [null, null],
      history: [],
    };

    expect(toPublicRoom(room, 0).turn).toBe(1);
  });

  it("alternates the challenge lead after every battle", () => {
    let activePlayer: 0 | 1 = 0;
    activePlayer = nextPlayerTurn(activePlayer);
    expect(activePlayer).toBe(1);
    activePlayer = nextPlayerTurn(activePlayer);
    expect(activePlayer).toBe(0);
  });
});
