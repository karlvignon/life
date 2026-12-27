import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, DUPLICATION_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const DUPLICATION_FLORA_CARD = Object.freeze({
  id: "flora:duplication-flora",
  familyId: "flora",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "DuplicationFlora",
  rulesText: cardPowerRulesTexts(DUPLICATION_POWER.id),
  behaviors: Object.freeze([seedRangeBehavior(3), DUPLICATION_POWER.behavior]),
}) satisfies CardDefinition;
