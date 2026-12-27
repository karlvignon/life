import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const HIGH_LIFE_MWSS_CARD = Object.freeze({
  id: "high-life:mwss",
  familyId: "high-life",
  patterns: Object.freeze({
    square: cardPattern("x=5;y=5;cells=1011101000100110110010000"),
  }),
  label: "MWSS",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
