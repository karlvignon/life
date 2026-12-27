import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const FLORA_CELL_CARD = Object.freeze({
  id: "flora:cell",
  familyId: "flora",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  rulesText: Object.freeze({
    square:
      "Pose 1 Flora. Un anneau complet de 8 alliées fait naître une cellule au centre.",
    hex: "Pose 1 Flora. Un anneau complet de 6 alliées fait naître une cellule au centre.",
  }),
  behaviors: Object.freeze([seedRangeBehavior(3)]),
  inStartingHand: true,
}) satisfies CardDefinition;
