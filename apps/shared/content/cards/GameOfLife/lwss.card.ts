import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const GAME_OF_LIFE_LWSS_CARD = Object.freeze({
  id: "game-of-life:lwss",
  familyId: "game-of-life",
  patterns: Object.freeze({
    square: cardPattern("x=4;y=4;cells=1011011100000111"),
  }),
  label: "LWSS",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
