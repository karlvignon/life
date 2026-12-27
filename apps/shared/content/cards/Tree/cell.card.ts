import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const TREE_CELL_CARD = Object.freeze({
  id: "tree:cell",
  familyId: "tree",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  rulesText: Object.freeze({
    square:
      "Pose 1 Tree. À sa naissance, refroidit de 2° ses 4 voisins tant qu’il reste en vie.",
    hex: "Pose 1 Tree. À sa naissance, refroidit de 2° ses 6 voisins tant qu’il reste en vie.",
  }),
  behaviors: Object.freeze([seedRangeBehavior(3)]),
  inStartingHand: true,
}) satisfies CardDefinition;
