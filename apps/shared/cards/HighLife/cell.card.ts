import type { CardDefinition } from "../Card.type";

export const HIGH_LIFE_CELL_CARD = Object.freeze({
  familyId: "high-life",
  patternId: "cell",
  label: "Cell",
  staminaCost: 1,
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
