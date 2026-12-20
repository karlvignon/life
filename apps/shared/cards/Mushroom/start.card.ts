import type { CardDefinition } from "../Card.type";

export const MUSHROOM_START_CARD = Object.freeze({
  familyId: "mushroom",
  patternId: "start",
  label: "START",
  staminaCost: 1,
  rulesText:
    "Départ Mushroom. Pose sans portée préalable et crée une portée de semis de 4 cases.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 4 },
    { type: "blind-seeding" as const },
  ]),
}) satisfies CardDefinition;
