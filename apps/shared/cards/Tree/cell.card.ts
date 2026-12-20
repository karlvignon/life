import type { CardDefinition } from "../Card.type";

export const TREE_CELL_CARD = Object.freeze({
  familyId: "tree",
  patternId: "cell",
  label: "Cell",
  staminaCost: 1,
  rulesText:
    "Pose 1 Tree. À sa naissance, refroidit de 2° ses 4 voisins tant qu’il reste en vie.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
