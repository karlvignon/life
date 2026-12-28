import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, VITALITY_POWER } from "../CardPower";
import { MUSHROOM_SEED_RANGE_VALUE, seedRangeBehavior } from "../SeedRange";

export const VITALITY_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:vitality-mushroom",
  familyId: "mushroom",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "VitalityMushroom",
  rulesText: cardPowerRulesTexts(VITALITY_POWER.id),
  behaviors: Object.freeze([
    seedRangeBehavior(MUSHROOM_SEED_RANGE_VALUE),
    VITALITY_POWER.behavior,
  ]),
}) satisfies CardDefinition;
