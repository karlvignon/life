import type { CardDefinition } from "../Card.type";

export const MUSHROOM_BIRTH_CARD = Object.freeze({
  familyId: "mushroom",
  patternId: "mushroom-birth",
  label: "Birth pattern",
  staminaCost: 40,
  followsBirthShape: true,
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
