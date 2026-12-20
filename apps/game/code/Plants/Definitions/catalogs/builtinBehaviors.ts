import {
  BIRTH_SHAPE_IDS,
  BIRTH_SHAPES,
  birthShapeBehaviorId,
} from "@/shared/contracts/BirthShape";
import type { BehaviorDefinition } from "../BehaviorDefinition";

/** Naissance selon la forme de la famille pour la partie en cours. */
export const FAMILY_BIRTH_BEHAVIOR_ID = "family-birth";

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
    stateBehaviorId: "relative-birth-sequence",
  },
  {
    id: "relative-birth-sequence",
    kind: "cell.relative-sequence",
    inheritableScore: -1,
    offsets: [
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: 0, y: -1 },
      { x: -1, y: 0 },
    ],
  },
  {
    id: "mushroom-cold-damage",
    kind: "weather.min-degree-damage",
    inheritableScore: 0,
    thresholdDegrees: 25,
    every: 10,
    lifeLoss: 10,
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
      property: "degrees" as const,
      mode: "absolute" as const,
      value: -2,
      lifetime: { type: "while-source-alive" as const },
    })),
  },
  { id: "seed-range", kind: "cell.passive", inheritableScore: 0 },
  { id: "blind-seeding", kind: "cell.passive", inheritableScore: 0 },
];
