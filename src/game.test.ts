import { describe, expect, it } from "vitest";
import { PIECES, resolveBattle } from "./game";

describe("Game of the Generals arbiter", () => {
  it("defines the standard 21-piece army", () => {
    expect(PIECES.reduce((total, piece) => total + piece.count, 0)).toBe(21);
  });

  it("uses rank order and treats equal ranks as a tie", () => {
    expect(resolveBattle("general_of_the_army", "sergeant")).toBe(0);
    expect(resolveBattle("captain", "colonel")).toBe(1);
    expect(resolveBattle("major", "major")).toBeNull();
  });

  it("applies the Spy, Private, and Flag exceptions", () => {
    expect(resolveBattle("spy", "general")).toBe(0);
    expect(resolveBattle("general", "spy")).toBe(1);
    expect(resolveBattle("flag", "spy")).toBe(1);
    expect(resolveBattle("spy", "private")).toBe(1);
    expect(resolveBattle("private", "spy")).toBe(0);
    expect(resolveBattle("spy", "spy")).toBeNull();
    expect(resolveBattle("private", "flag")).toBe(0);
    expect(resolveBattle("flag", "general")).toBe(1);
    expect(resolveBattle("flag", "flag")).toBe(0);
  });
});
