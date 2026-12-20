import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const GAME_OF_LIFE_CELL_CARD = Object.freeze({
  id: "game-of-life:cell",
  familyId: "game-of-life",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "Cell",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
