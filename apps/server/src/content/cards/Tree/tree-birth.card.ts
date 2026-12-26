import type { CardDefinition } from "../Card.type";
import { seedRangeBehavior } from "../SeedRange";

export const TREE_BIRTH_CARD = Object.freeze({
  id: "tree:tree-birth",
  familyId: "tree",
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
