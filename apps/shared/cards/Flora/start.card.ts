import type { CardDefinition } from "../Card.type";

export const FLORA_START_CARD = Object.freeze({
  familyId: "flora",
  patternId: "start",
  label: "START",
  staminaCost: 1,
  rulesText:
    "Départ Flora. Pose sans portée préalable et crée une portée de semis de 4 cases.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 4 },
    { type: "blind-seeding" as const },
  ]),
}) satisfies CardDefinition;
