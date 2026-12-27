import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const GAME_OF_LIFE_MWSS_CARD = Object.freeze({
  id: "game-of-life:mwss",
  familyId: "game-of-life",
  patterns: Object.freeze({
    square: cardPattern("x=5;y=5;cells=1011101000100110110010000"),
  }),
  label: "MWSS",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
