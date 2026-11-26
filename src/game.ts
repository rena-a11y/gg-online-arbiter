export const PIECES = [
  { id: "general_of_the_army", name: "General of the Army (5-star)", count: 1, strength: 0 },
  { id: "general", name: "General (4-star)", count: 1, strength: 1 },
  { id: "lieutenant_general", name: "Lieutenant General (3-star)", count: 1, strength: 2 },
  { id: "major_general", name: "Major General (2-star)", count: 1, strength: 3 },
  { id: "brigadier_general", name: "Brigadier General (1-star)", count: 1, strength: 4 },
  { id: "colonel", name: "Colonel", count: 1, strength: 5 },
  { id: "lieutenant_colonel", name: "Lieutenant Colonel", count: 1, strength: 6 },
  { id: "major", name: "Major", count: 1, strength: 7 },
  { id: "captain", name: "Captain", count: 1, strength: 8 },
  { id: "first_lieutenant", name: "First Lieutenant", count: 1, strength: 9 },
  { id: "second_lieutenant", name: "Second Lieutenant", count: 1, strength: 10 },
  { id: "sergeant", name: "Sergeant", count: 1, strength: 11 },
  { id: "private", name: "Private", count: 6, strength: 12 },
  { id: "spy", name: "Spy", count: 2 },
  { id: "flag", name: "Flag", count: 1 },
] as const;

export type PieceId = (typeof PIECES)[number]["id"];
export type PieceDefinition = {
  id: PieceId;
  name: string;
  count: number;
  strength?: number;
};

export interface BattleResult {
  round: number;
  pieces: [PieceId, PieceId];
  winner: 0 | 1 | null;
}

export interface PublicBattleResult {
  round: number;
  pieces: [PieceId | null, PieceId | null];
  winner: 0 | 1 | null;
}

export function getPiece(pieceId: string): PieceDefinition | undefined {
  return PIECES.find((piece) => piece.id === pieceId);
}

export function resolveBattle(attackerId: PieceId, defenderId: PieceId): 0 | 1 | null {
  const attacker = getPiece(attackerId);
  const defender = getPiece(defenderId);

  if (!attacker || !defender) {
    throw new Error("Cannot resolve a battle with an unknown piece.");
  }

  if (attackerId === "flag") {
    return defenderId === "flag" ? 0 : 1;
  }
  if (defenderId === "flag") {
    return 0;
  }
  if (attackerId === "spy") {
    if (defenderId === "private") return 1;
    return defenderId === "spy" ? null : 0;
  }
  if (defenderId === "spy") {
    return attackerId === "private" ? 0 : 1;
  }
  if (attacker.strength === defender.strength) {
    return null;
  }

  if (attacker.strength === undefined || defender.strength === undefined) {
    throw new Error("Cannot compare pieces without a rank.");
  }
  return attacker.strength < defender.strength ? 0 : 1;
}
