import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { GUARDIAN_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const GUARDIAN_TREE_CARD = Object.freeze({
  id: "tree:guardian-tree",
  familyId: "tree",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "GuardianTree",
  rulesText: GUARDIAN_POWER.rulesText,
  behaviors: Object.freeze([seedRangeBehavior(3), GUARDIAN_POWER.behavior]),
}) satisfies CardDefinition;
