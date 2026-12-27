import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const GAME_OF_LIFE_CELL_CARD = Object.freeze({
  id: "game-of-life:cell",
  familyId: "game-of-life",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
