import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const HIGH_LIFE_START_CARD = Object.freeze({
  id: "high-life:start",
  familyId: "high-life",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "START",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 4 },
    { type: "blind-seeding" as const },
  ]),
}) satisfies CardDefinition;
