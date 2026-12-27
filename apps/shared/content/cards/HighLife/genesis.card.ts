import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const HIGH_LIFE_GENESIS_CARD = Object.freeze({
  id: "high-life:genesis",
  familyId: "high-life",
  patterns: Object.freeze({
    square: cardPattern("x=6;y=5;cells=011111100001000001100010001000"),
  }),
  label: "Genesis",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
