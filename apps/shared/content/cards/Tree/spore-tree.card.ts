import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, SPORE_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const SPORE_TREE_CARD = Object.freeze({
  id: "tree:spore-tree",
  familyId: "tree",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "SporeTree",
  rulesText: cardPowerRulesTexts(SPORE_POWER.id),
  behaviors: Object.freeze([seedRangeBehavior(3), SPORE_POWER.behavior]),
}) satisfies CardDefinition;
