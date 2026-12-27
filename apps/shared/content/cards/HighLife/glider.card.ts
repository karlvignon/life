import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const HIGH_LIFE_GLIDER_CARD = Object.freeze({
  id: "high-life:glider",
  familyId: "high-life",
  patterns: Object.freeze({ square: cardPattern("x=3;y=3;cells=010001111") }),
  label: "Glider",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
