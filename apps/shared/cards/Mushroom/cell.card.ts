import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const MUSHROOM_CELL_CARD = Object.freeze({
  id: "mushroom:cell",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "Cell",
  rulesText:
    "Pose 1 Mushroom. Quatre alliés en croix font naître une cellule au centre.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
