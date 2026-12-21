import type { CardDefinition } from "../Card.type";

export const MUSHROOM_BIRTH_CARD = Object.freeze({
  id: "mushroom:mushroom-birth",
  familyId: "mushroom",
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
