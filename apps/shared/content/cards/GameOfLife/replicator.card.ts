import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const GAME_OF_LIFE_REPLICATOR_CARD = Object.freeze({
  id: "game-of-life:replicator",
  familyId: "game-of-life",
  patterns: Object.freeze({
    square: cardPattern("x=5;y=5;cells=0011101001100011001011100"),
  }),
  label: "Replicator",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
