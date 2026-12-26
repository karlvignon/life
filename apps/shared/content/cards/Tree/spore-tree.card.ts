import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { SPORE_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const SPORE_TREE_CARD = Object.freeze({
  id: "tree:spore-tree",
  familyId: "tree",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "SporeTree",
  rulesText: SPORE_POWER.rulesText,
  behaviors: Object.freeze([seedRangeBehavior(3), SPORE_POWER.behavior]),
}) satisfies CardDefinition;
