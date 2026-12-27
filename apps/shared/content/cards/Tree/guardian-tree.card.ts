import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, GUARDIAN_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const GUARDIAN_TREE_CARD = Object.freeze({
  id: "tree:guardian-tree",
  familyId: "tree",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "GuardianTree",
  rulesText: cardPowerRulesTexts(GUARDIAN_POWER.id),
  behaviors: Object.freeze([seedRangeBehavior(3), GUARDIAN_POWER.behavior]),
}) satisfies CardDefinition;
