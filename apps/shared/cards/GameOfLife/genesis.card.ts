import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const GAME_OF_LIFE_GENESIS_CARD = Object.freeze({
  id: "game-of-life:genesis",
  familyId: "game-of-life",
  pattern: cardPattern("x=6;y=5;cells=011111100001000001100010001000"),
  label: "Genesis",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
