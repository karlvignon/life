import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { VITALITY_POWER } from "../CardPower";

export const VITALITY_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:vitality-mushroom",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "VitalityMushroom",
  rulesText: VITALITY_POWER.rulesText,
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    VITALITY_POWER.behavior,
  ]),
}) satisfies CardDefinition;
