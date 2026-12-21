import type { CardDefinition } from "../Card.type";

export const TREE_BIRTH_CARD = Object.freeze({
  id: "tree:tree-birth",
  familyId: "tree",
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
