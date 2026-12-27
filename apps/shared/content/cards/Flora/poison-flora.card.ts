import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, POISON_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const POISON_FLORA_CARD = Object.freeze({
  id: "flora:poison-flora",
  familyId: "flora",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "PoisonFlora",
  rulesText: cardPowerRulesTexts(POISON_POWER.id),
  behaviors: Object.freeze([seedRangeBehavior(3), POISON_POWER.behavior]),
}) satisfies CardDefinition;
