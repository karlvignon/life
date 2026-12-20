import { BehaviorInheritanceScore, type CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const TURNING_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:turning-mushroom",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1", "turning-mushroom"),
  label: "TurningMushroom",
  rulesText:
    "Croissance — chaque naissance part de la précédente : ↓, ↓, →, →, puis recommence.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    {
      type: "relative-birth-sequence" as const,
      inheritableScore: BehaviorInheritanceScore.INFINITE,
      offsets: Object.freeze([
        Object.freeze({ offsetX: 0, offsetY: 1 }),
        Object.freeze({ offsetX: 0, offsetY: 1 }),
        Object.freeze({ offsetX: 1, offsetY: 0 }),
        Object.freeze({ offsetX: 1, offsetY: 0 }),
      ]),
    },
  ]),
}) satisfies CardDefinition;
