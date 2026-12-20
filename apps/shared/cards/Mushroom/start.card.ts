import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const MUSHROOM_START_CARD = Object.freeze({
  id: "mushroom:start",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "START",
  rulesText:
    "Départ Mushroom. Pose sans portée préalable et crée une portée de semis de 4 cases.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 4 },
    { type: "blind-seeding" as const },
  ]),
}) satisfies CardDefinition;
