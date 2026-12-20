import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const HIGH_LIFE_GLIDER_CARD = Object.freeze({
  id: "high-life:glider",
  familyId: "high-life",
  pattern: cardPattern("x=3;y=3;cells=010001111"),
  label: "Glider",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
