import { describe, expect, it } from "vitest";
import { toPublicRoom, type GameRoom } from "../lib/server";

describe("public lobby state", () => {
  it("reports locked status without revealing either selected rank or session token", () => {
    const room: GameRoom = {
      code: "ABC234",
      status: "playing",
      round: 1,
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
});
