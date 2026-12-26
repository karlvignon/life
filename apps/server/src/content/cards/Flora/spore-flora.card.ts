import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { SPORE_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const SPORE_FLORA_CARD = Object.freeze({
  id: "flora:spore-flora",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "SporeFlora",
  rulesText: SPORE_POWER.rulesText,
  behaviors: Object.freeze([seedRangeBehavior(3), SPORE_POWER.behavior]),
}) satisfies CardDefinition;
