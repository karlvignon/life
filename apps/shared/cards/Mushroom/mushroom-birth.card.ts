import type { CardDefinition } from "../Card.type";

export const MUSHROOM_BIRTH_CARD = Object.freeze({
  familyId: "mushroom",
  patternId: "mushroom-birth",
  label: "Birth pattern",
  staminaCost: 40,
  rulesText:
    "Pose les 4 parents en croix : un nouveau Mushroom peut naître au centre au prochain cycle.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
