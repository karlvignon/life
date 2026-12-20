import type { CardDefinition } from "../Card.type";

export const FLORA_BIRTH_CARD = Object.freeze({
  familyId: "flora",
  patternId: "flora-birth",
  label: "Birth pattern",
  staminaCost: 80,
  rulesText:
    "Pose un anneau de 8 Flora : une nouvelle cellule peut naître au centre au prochain cycle.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
