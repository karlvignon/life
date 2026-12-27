import { BLIND_SEEDING_BEHAVIOR } from "../../behaviors";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const HIGH_LIFE_START_CARD = Object.freeze({
  id: "high-life:start",
  familyId: "high-life",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "START",
  behaviors: Object.freeze([seedRangeBehavior(4), BLIND_SEEDING_BEHAVIOR]),
}) satisfies CardDefinition;
