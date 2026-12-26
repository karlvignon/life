import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const TREE_FIVE_CELL_CROSS_CARD = Object.freeze({
  id: "tree:five-cell-cross",
  familyId: "tree",
  pattern: cardPattern("x=3;y=3;cells=010111010"),
  label: "5-cell cross",
  rulesText:
    "Pose 5 Tree en croix. Chaque naissance applique son aura de froid aux voisins orthogonaux.",
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
