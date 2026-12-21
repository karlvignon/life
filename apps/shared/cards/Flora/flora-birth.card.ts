import type { CardDefinition } from "../Card.type";

export const FLORA_BIRTH_CARD = Object.freeze({
  id: "flora:flora-birth",
  familyId: "flora",
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
