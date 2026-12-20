import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const MUSHROOM_SPROUT_CARD = Object.freeze({
  id: "mushroom:mushroom-sprout",
  familyId: "mushroom",
  pattern: cardPattern("x=3;y=3;cells=000010010", "mushroom-sprout"),
  label: "Sprout",
  rulesText:
    "Pose 2 pousses. Chaque paire alignée prolonge la pousse d’une cellule, avec 7 de reproductibilité.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
