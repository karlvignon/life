import { BehaviorInheritanceScore, type CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const TURNING_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:turning-mushroom",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1", "turning-mushroom"),
  label: "TurningMushroom",
  rulesText:
    "Croissance — chaque naissance part de la précédente : ↓, ↓, →, →, puis recommence.",
  behaviors: Object.freeze([
    seedRangeBehavior(3),
    {
      kind: "cell.relative-sequence" as const,
      id: "turning-mushroom-sequence",
      inheritableScore: BehaviorInheritanceScore.INFINITE,
      offsets: Object.freeze([
        Object.freeze({ x: 0, y: 1 }),
        Object.freeze({ x: 0, y: 1 }),
        Object.freeze({ x: 1, y: 0 }),
        Object.freeze({ x: 1, y: 0 }),
      ]),
    },
  ]),
}) satisfies CardDefinition;
