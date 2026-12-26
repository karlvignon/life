import type { CardDefinition } from "../Card.type";
import { seedRangeBehavior } from "../SeedRange";

export const FLORA_BIRTH_CARD = Object.freeze({
  id: "flora:flora-birth",
  familyId: "flora",
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
