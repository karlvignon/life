import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const STATIC_CELL_CARD = Object.freeze({
  id: "static:cell",
  familyId: "static",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "Cell",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
