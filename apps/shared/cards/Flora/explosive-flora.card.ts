import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { EXPLOSIVE_POWER } from "../CardPower";

export const EXPLOSIVE_FLORA_CARD = Object.freeze({
  id: "flora:explosive-flora",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "ExplosiveFlora",
  rulesText: EXPLOSIVE_POWER.rulesText,
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    EXPLOSIVE_POWER.behavior,
  ]),
}) satisfies CardDefinition;
