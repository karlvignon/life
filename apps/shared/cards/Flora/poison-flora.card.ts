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

export const POISON_FLORA_CARD = Object.freeze({
  familyId: "flora",
  patternId: "poison-flora",
  label: "PoisonFlora",
  staminaCost: 25,
  rulesText:
    "À chaque cycle, inflige 10 dégâts aux 8 cellules voisines — même aux alliées.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    {
      type: "lifecycle-effects" as const,
      id: "poison-flora-cycle",
      inheritableScore: BehaviorInheritanceScore.INFINITE,
      onCycle: Object.freeze({
        effects: Object.freeze(
          MOORE_NEIGHBORS.map((target) =>
            Object.freeze({
              type: "damage" as const,
              target,
              amount: 10,
            }),
          ),
        ),
      }),
    },
  ]),
}) satisfies CardDefinition;
