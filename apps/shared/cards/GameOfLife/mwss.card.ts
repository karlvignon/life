import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const GAME_OF_LIFE_MWSS_CARD = Object.freeze({
  id: "game-of-life:mwss",
  familyId: "game-of-life",
  pattern: cardPattern("x=5;y=5;cells=1011101000100110110010000"),
  label: "MWSS",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
