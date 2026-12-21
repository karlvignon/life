import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { POISON_POWER } from "../CardPower";

export const POISON_FLORA_CARD = Object.freeze({
  id: "flora:poison-flora",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "PoisonFlora",
  rulesText: POISON_POWER.rulesText,
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    POISON_POWER.behavior,
  ]),
}) satisfies CardDefinition;
