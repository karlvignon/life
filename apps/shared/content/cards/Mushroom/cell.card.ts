import { BIRTH_RULES_TOKEN } from "../BirthCard";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { MUSHROOM_SEED_RANGE_VALUE, seedRangeBehavior } from "../SeedRange";

export const MUSHROOM_CELL_CARD = Object.freeze({
  id: "mushroom:cell",
  familyId: "mushroom",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  rulesText: `Pose 1 Mushroom. ${BIRTH_RULES_TOKEN}`,
  behaviors: Object.freeze([seedRangeBehavior(MUSHROOM_SEED_RANGE_VALUE)]),
  inStartingHand: true,
}) satisfies CardDefinition;
