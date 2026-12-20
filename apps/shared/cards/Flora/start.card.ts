import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const FLORA_START_CARD = Object.freeze({
  id: "flora:start",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "START",
  rulesText:
    "Départ Flora. Pose sans portée préalable et crée une portée de semis de 4 cases.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 4 },
    { type: "blind-seeding" as const },
  ]),
}) satisfies CardDefinition;
