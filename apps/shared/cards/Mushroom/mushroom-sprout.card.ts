import type { CardDefinition } from "../Card.type";

export const MUSHROOM_SPROUT_CARD = Object.freeze({
  familyId: "mushroom",
  essenceId: "mushroom-sprout",
  patternId: "mushroom-sprout",
  label: "Sprout",
  staminaCost: 20,
  rulesText:
    "Pose 2 pousses. Chaque paire alignée prolonge la pousse d’une cellule, avec 7 de reproductibilité.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
