import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const GAME_OF_LIFE_BLINKER_CARD = Object.freeze({
  id: "game-of-life:blinker",
  familyId: "game-of-life",
  patterns: Object.freeze({ square: cardPattern("x=3;y=1;cells=111") }),
  label: "Blinker",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
