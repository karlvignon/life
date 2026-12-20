import type { CardDefinition } from "../Card.type";

export const FLORA_BIRTH_CARD = Object.freeze({
  familyId: "flora",
  patternId: "flora-birth",
  label: "Birth pattern",
  staminaCost: 80,
  followsBirthShape: true,
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
