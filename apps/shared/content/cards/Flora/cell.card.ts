import { BIRTH_RULES_TOKEN } from "../BirthCard";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const FLORA_CELL_CARD = Object.freeze({
  id: "flora:cell",
  familyId: "flora",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  rulesText: `Pose 1 Flora. ${BIRTH_RULES_TOKEN}`,
  behaviors: Object.freeze([seedRangeBehavior(3)]),
  inStartingHand: true,
}) satisfies CardDefinition;
