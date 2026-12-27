import { BLIND_SEEDING_BEHAVIOR } from "../../behaviors";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const STATIC_START_CARD = Object.freeze({
  id: "static:start",
  familyId: "static",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "START",
  behaviors: Object.freeze([seedRangeBehavior(4), BLIND_SEEDING_BEHAVIOR]),
}) satisfies CardDefinition;
