import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const HIGH_LIFE_LWSS_CARD = Object.freeze({
  id: "high-life:lwss",
  familyId: "high-life",
  pattern: cardPattern("x=4;y=4;cells=1011011100000111"),
  label: "LWSS",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
