import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const MUSHROOM_CELL_CARD = Object.freeze({
  id: "mushroom:cell",
  familyId: "mushroom",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  rulesText: Object.freeze({
    square:
      "Pose 1 Mushroom. Quatre alliés en croix font naître une cellule au centre.",
    hex: "Pose 1 Mushroom. Trois alliés en triangle font naître une cellule au centre.",
  }),
  behaviors: Object.freeze([seedRangeBehavior(3)]),
  inStartingHand: true,
}) satisfies CardDefinition;
