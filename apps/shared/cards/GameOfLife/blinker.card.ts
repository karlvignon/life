import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const GAME_OF_LIFE_BLINKER_CARD = Object.freeze({
  id: "game-of-life:blinker",
  familyId: "game-of-life",
  pattern: cardPattern("x=3;y=1;cells=111"),
  label: "Blinker",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
