import {
  BIRTH_SHAPE_IDS,
  BIRTH_SHAPES,
  birthShapeBehaviorId,
} from "../birthShapes";
import { BLIND_SEEDING_BEHAVIOR, type BehaviorDefinition } from "../behaviors";
import { FIXTURE_BEHAVIORS } from "../fixtures";

/** Naissance selon la forme de la famille pour la partie en cours. */
export const FAMILY_BIRTH_BEHAVIOR_ID = "family-birth";

/** Annule tous les dégâts subis : porté par les Fixtures. */
export const FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID = "fixture-damage-immunity";

/** Vie que le froid retire à un champignon, à chaque coup. */
export const COLD_DAMAGE = 1;

export const BUILTIN_BEHAVIOR_DEFINITIONS: ReadonlyArray<BehaviorDefinition> = [
  {
    id: "conway-b3-s23",
    kind: "evolution.life-like",
    inheritableScore: 0,
    birthNeighborCounts: [3],
    survivalNeighborCounts: [2, 3],
  },
  {
    id: "highlife-b36-s23",
    kind: "evolution.life-like",
    inheritableScore: 0,
    birthNeighborCounts: [3, 6],
    survivalNeighborCounts: [2, 3],
  },
  {
    id: FAMILY_BIRTH_BEHAVIOR_ID,
    kind: "evolution.family-birth",
    inheritableScore: 0,
  },
  // Une règle par forme de naissance : `family-birth` applique celle de la
  // famille pour la partie en cours.
  ...BIRTH_SHAPE_IDS.map((shapeId): BehaviorDefinition => ({
    id: birthShapeBehaviorId(shapeId),
    kind: "evolution.pattern-birth",
    inheritableScore: 0,
    parentScope: "family",
    offsets: BIRTH_SHAPES[shapeId].offsets,
  })),
  {
    id: "mushroom-sprout-birth",
    kind: "evolution.pattern-birth",
    inheritableScore: 0,
    parentScope: "essence",
    offsets: [
      { x: 0, y: 1 },
      { x: 0, y: 2 },
    ],
  },
  {
    id: "turning-mushroom-sequence-birth",
    kind: "evolution.relative-sequence",
    inheritableScore: 0,
  },
  {
    id: "mushroom-cold-damage",
    kind: "weather.min-degree-damage",
    inheritableScore: 0,
    thresholdDegrees: 25,
    every: 10,
    lifeLoss: COLD_DAMAGE,
  },
  {
    id: "tree-temperature-aura",
    kind: "lifecycle.effects",
    inheritableScore: 0,
    onBirth: [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ].map((target) => ({
      type: "modifier:add" as const,
      target,
      key: "tree-neighbor-temperature",
      attribute: "degrees" as const,
      operation: "add" as const,
      value: -2,
      lifetime: { type: "while-source-alive" as const },
    })),
  },
  {
    id: FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
    kind: "cell.modifiers",
    inheritableScore: 0,
    modifiers: [{ attribute: "damageResistance", operation: "add", value: 1 }],
  },
  BLIND_SEEDING_BEHAVIOR,
  // Ce que portent les fixtures, et ce que leur capture active.
  ...FIXTURE_BEHAVIORS.filter(({ id }) => id !== BLIND_SEEDING_BEHAVIOR.id),
];
