import { TREE_SAPLING_CYCLES } from "../../essences";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

const SAPLING_TEXT = `Un arbre naît à côté tous les ${TREE_SAPLING_CYCLES} cycles.`;

export const TREE_CELL_CARD = Object.freeze({
  id: "tree:cell",
  familyId: "tree",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "Cell",
  rulesText: Object.freeze({
    square: `${SAPLING_TEXT} Refroidit de 2° ses 4 voisins.`,
    hex: `${SAPLING_TEXT} Refroidit de 2° ses 6 voisins.`,
  }),
  behaviors: Object.freeze([seedRangeBehavior(3)]),
  inStartingHand: true,
}) satisfies CardDefinition;
