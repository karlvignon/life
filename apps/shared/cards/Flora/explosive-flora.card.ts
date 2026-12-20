import {
  BehaviorInheritanceScore,
  type CardDefinition,
  type RelativeCardEffectTarget,
} from "../Card.type";

const MOORE_NEIGHBORS: ReadonlyArray<RelativeCardEffectTarget> = Object.freeze(
  [-1, 0, 1].flatMap((offsetY) =>
    [-1, 0, 1]
      .filter((offsetX) => offsetX !== 0 || offsetY !== 0)
      .map((offsetX) => Object.freeze({ offsetX, offsetY })),
  ),
);

export const EXPLOSIVE_FLORA_CARD = Object.freeze({
  familyId: "flora",
  patternId: "explosive-flora",
  label: "ExplosiveFlora",
  staminaCost: 20,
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
