import {
  type CardDefinition,
  type RelativeCardEffectTarget,
} from "../Card.type";
import { cardPattern } from "../CardPattern";

const CROSS_NEIGHBORS: ReadonlyArray<RelativeCardEffectTarget> = Object.freeze([
  Object.freeze({ offsetX: 0, offsetY: -1 }),
  Object.freeze({ offsetX: 1, offsetY: 0 }),
  Object.freeze({ offsetX: 0, offsetY: 1 }),
  Object.freeze({ offsetX: -1, offsetY: 0 }),
]);

export const DUPLICATION_FLORA_CARD = Object.freeze({
  id: "flora:duplication-flora",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "DuplicationFlora",
  rulesText:
    "Râle d’agonie — fait naître jusqu’à 4 DuplicationFlora en croix. Transmissible sur 2 générations.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    {
      type: "lifecycle-effects" as const,
      id: "duplication-flora-death",
      inheritableScore: 2,
      onDeath: Object.freeze(
        CROSS_NEIGHBORS.map((target) =>
          Object.freeze({
            type: "spawn-essence" as const,
            target,
            essenceId: "flora",
            collision: "if-empty" as const,
            inheritSourceBehaviors: true,
          }),
        ),
      ),
    },
  ]),
}) satisfies CardDefinition;
