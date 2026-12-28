import {
  BIRTH_SHAPE_IDS,
  birthShapeBehaviorId,
  birthShapeForm,
} from "../birthShapes";
import { BLIND_SEEDING_BEHAVIOR, type BehaviorDefinition } from "../behaviors";
import {
  MUSHROOM_BLOOM_MINIMUM_PARENTS,
  TREE_SAPLING_CYCLES,
} from "../essences";
import { FIXTURE_BEHAVIORS } from "../fixtures";
import type { GridKind, GridShape } from "../map/grid";
import { byGridKind, DEFAULT_GRID_KIND } from "../map/mapGrid";

/** Naissance selon la forme de la famille pour la partie en cours. */
export const FAMILY_BIRTH_BEHAVIOR_ID = "family-birth";

/** Naissance d'un Sprout 2 : la tête de sa course, vers le waypoint. */
export const MUSHROOM_SPROUT_2_BIRTH_BEHAVIOR_ID = "mushroom-sprout-2-birth";

/** Naissance des Blooms : une floraison, et un rejeton par parent. */
export const MUSHROOM_BLOOM_BIRTH_BEHAVIOR_ID = "mushroom-bloom-birth";

/** Naissance d'un arbre : le rejeton d'un autre, à côté de lui. */
export const TREE_SAPLING_BEHAVIOR_ID = "tree-sapling-birth";

/** Annule tous les dégâts subis : porté par les Fixtures. */
export const FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID = "fixture-damage-immunity";

/** Vie que le froid retire à un champignon, à chaque coup. */
export const COLD_DAMAGE = 1;

/**
 * Voisines qu'il faut pour naître et pour survivre, selon le nombre de
 * voisines d'une case. L'identifiant de la règle garde le nom de sa version
 * carrée : c'est lui que les essences citent.
 */
const LIFE_LIKE_COUNTS: Readonly<
  Record<GridKind, Readonly<Record<"conway" | "highlife", LifeLikeCounts>>>
> = {
  // 8 voisines : B3/S23 et B36/S23.
  square: {
    conway: { birth: [3], survival: [2, 3] },
    highlife: { birth: [3, 6], survival: [2, 3] },
  },
  // 6 voisines : B2/S34 et B25/S34.
  hex: {
    conway: { birth: [2], survival: [3, 4] },
    highlife: { birth: [2, 5], survival: [3, 4] },
  },
};

interface LifeLikeCounts {
  readonly birth: ReadonlyArray<number>;
  readonly survival: ReadonlyArray<number>;
}

/**
 * Les comportements intégrés, écrits avec la forme des cases : les voisines,
 * et les cases à côté ne sont pas les mêmes d'une grille à l'autre.
 */
function builtinBehaviors(shape: GridShape): ReadonlyArray<BehaviorDefinition> {
  const counts = LIFE_LIKE_COUNTS[shape.kind];
  return [
    {
      id: "conway-b3-s23",
      kind: "evolution.life-like",
      inheritableScore: 0,
      birthNeighborCounts: counts.conway.birth,
      survivalNeighborCounts: counts.conway.survival,
    },
    {
      id: "highlife-b36-s23",
      kind: "evolution.life-like",
      inheritableScore: 0,
      birthNeighborCounts: counts.highlife.birth,
      survivalNeighborCounts: counts.highlife.survival,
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
      offsets: birthShapeForm(shapeId, shape.kind).offsets,
    })),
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
      id: TREE_SAPLING_BEHAVIOR_ID,
      kind: "evolution.sapling",
      inheritableScore: 0,
      every: TREE_SAPLING_CYCLES,
      offsets: shape.adjacentOffsets,
    },
    {
      id: "tree-temperature-aura",
      kind: "lifecycle.effects",
      inheritableScore: 0,
      onBirth: shape.adjacentOffsets.map((target) => ({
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
      modifiers: [
        { attribute: "damageResistance", operation: "add", value: 1 },
      ],
    },
    BLIND_SEEDING_BEHAVIOR,
    // Ce que portent les fixtures, et ce que leur capture active.
    ...FIXTURE_BEHAVIORS.filter(({ id }) => id !== BLIND_SEEDING_BEHAVIOR.id),
    {
      id: MUSHROOM_SPROUT_2_BIRTH_BEHAVIOR_ID,
      kind: "evolution.waypoint-run",
      inheritableScore: 0,
    },
    {
      id: MUSHROOM_BLOOM_BIRTH_BEHAVIOR_ID,
      kind: "evolution.bloom",
      inheritableScore: 0,
      minimumParents: MUSHROOM_BLOOM_MINIMUM_PARENTS,
      offsets: shape.adjacentOffsets,
    },
  ];
}

/** Les comportements intégrés d'une partie sur ce type de grille. */
export const builtinBehaviorsOf = byGridKind(builtinBehaviors);

/** Les comportements intégrés sur une grille carrée, celle par défaut. */
export const BUILTIN_BEHAVIOR_DEFINITIONS: ReadonlyArray<BehaviorDefinition> =
  builtinBehaviorsOf(DEFAULT_GRID_KIND);
