import { describe, expect, it } from "vitest";
import { assertPlayerTurn, nextPlayerTurn, toPublicRoom, type GameRoom } from "../lib/server";

describe("public lobby state", () => {
  it("reports locked status without revealing either selected rank or session token", () => {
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
    expect(serialized).not.toContain("spy");
    expect(serialized).not.toContain("general");
    expect(serialized).not.toContain("private-token");
  });

  it("only allows the player whose turn is active to submit", () => {
    const room: GameRoom = {
      code: "ABC234",
      status: "playing",
      round: 1,
      turn: 1,
      players: [null, null],
      history: [],
    };

    expect(toPublicRoom(room, 0).turn).toBe(1);
    expect(() => assertPlayerTurn(room, 0)).toThrow("It's not your turn.");
    expect(() => assertPlayerTurn(room, 1)).not.toThrow();
  });

  it("alternates the active player after each submission", () => {
    let activePlayer: 0 | 1 = 0;
    activePlayer = nextPlayerTurn(activePlayer);
    expect(activePlayer).toBe(1);
    activePlayer = nextPlayerTurn(activePlayer);
    expect(activePlayer).toBe(0);
  });
});
