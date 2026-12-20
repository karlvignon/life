import type { CardDefinition } from "../Card.type";

export const FLORA_CELL_CARD = Object.freeze({
  familyId: "flora",
  patternId: "cell",
  label: "Cell",
  staminaCost: 1,
  rulesText:
    "Pose 1 Flora. Un anneau complet de 8 alliées fait naître une cellule au centre.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
