import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const HIGH_LIFE_TOAD_CARD = Object.freeze({
  id: "high-life:toad",
  familyId: "high-life",
  patterns: Object.freeze({ square: cardPattern("x=4;y=2;cells=01111110") }),
  label: "Toad",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
