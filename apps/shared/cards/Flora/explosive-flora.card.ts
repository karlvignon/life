import {
  BehaviorInheritanceScore,
  type CardDefinition,
  type RelativeCardEffectTarget,
} from "../Card.type";
import { cardPattern } from "../CardPattern";

const MOORE_NEIGHBORS: ReadonlyArray<RelativeCardEffectTarget> = Object.freeze(
  [-1, 0, 1].flatMap((offsetY) =>
    [-1, 0, 1]
      .filter((offsetX) => offsetX !== 0 || offsetY !== 0)
      .map((offsetX) => Object.freeze({ offsetX, offsetY })),
  ),
);

export const EXPLOSIVE_FLORA_CARD = Object.freeze({
  id: "flora:explosive-flora",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "ExplosiveFlora",
  rulesText:
    "Râle d’agonie — inflige 100 dégâts aux 8 cellules voisines, alliées comme ennemies.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    {
      type: "lifecycle-effects" as const,
      id: "explosive-flora-death",
      inheritableScore: BehaviorInheritanceScore.INFINITE,
      onDeath: Object.freeze(
        MOORE_NEIGHBORS.map((target) =>
          Object.freeze({
            type: "damage" as const,
            target,
            amount: 100,
          }),
        ),
      ),
    },
  ]),
}) satisfies CardDefinition;
