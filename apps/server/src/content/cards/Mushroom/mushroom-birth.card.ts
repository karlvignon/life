import type { CardDefinition } from "../Card.type";
import { seedRangeBehavior } from "../SeedRange";

export const MUSHROOM_BIRTH_CARD = Object.freeze({
  id: "mushroom:mushroom-birth",
  familyId: "mushroom",
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
