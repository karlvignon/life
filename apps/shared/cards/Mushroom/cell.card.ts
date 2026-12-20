import type { CardDefinition } from "../Card.type";

export const MUSHROOM_CELL_CARD = Object.freeze({
  familyId: "mushroom",
  patternId: "cell",
  label: "Cell",
  staminaCost: 1,
  rulesText:
    "Pose 1 Mushroom. Quatre alliés en croix font naître une cellule au centre.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
