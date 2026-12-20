import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const FLORA_CELL_CARD = Object.freeze({
  id: "flora:cell",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "Cell",
  rulesText:
    "Pose 1 Flora. Un anneau complet de 8 alliées fait naître une cellule au centre.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
