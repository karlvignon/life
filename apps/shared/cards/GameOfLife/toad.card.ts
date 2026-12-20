import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const GAME_OF_LIFE_TOAD_CARD = Object.freeze({
  id: "game-of-life:toad",
  familyId: "game-of-life",
  pattern: cardPattern("x=4;y=2;cells=01111110"),
  label: "Toad",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
