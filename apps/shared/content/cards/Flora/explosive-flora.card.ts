import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, EXPLOSIVE_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const EXPLOSIVE_FLORA_CARD = Object.freeze({
  id: "flora:explosive-flora",
  familyId: "flora",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "SeedburstFlora",
  rulesText: cardPowerRulesTexts(EXPLOSIVE_POWER.id),
  behaviors: Object.freeze([seedRangeBehavior(3), EXPLOSIVE_POWER.behavior]),
}) satisfies CardDefinition;
