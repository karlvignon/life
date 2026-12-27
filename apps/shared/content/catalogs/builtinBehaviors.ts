import {
  BIRTH_SHAPE_IDS,
  birthShapeBehaviorId,
  birthShapeForm,
} from "../birthShapes";
import { BLIND_SEEDING_BEHAVIOR, type BehaviorDefinition } from "../behaviors";
import { FIXTURE_BEHAVIORS } from "../fixtures";
import {
  oppositeOffset,
  scaleOffset,
  type GridKind,
  type GridShape,
} from "../map/grid";
import { byGridKind, DEFAULT_GRID_KIND } from "../map/mapGrid";

/** Naissance selon la forme de la famille pour la partie en cours. */
export const FAMILY_BIRTH_BEHAVIOR_ID = "family-birth";

/** Naissance d'un Sprout 2 : la tête de sa course, vers le waypoint. */
export const MUSHROOM_SPROUT_2_BIRTH_BEHAVIOR_ID = "mushroom-sprout-2-birth";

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
 * les cases à côté et la case de derrière ne sont pas les mêmes d'une grille
 * à l'autre.
 */
function builtinBehaviors(shape: GridShape): ReadonlyArray<BehaviorDefinition> {
  const counts = LIFE_LIKE_COUNTS[shape.kind];
  const behind = oppositeOffset(shape.forward);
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
      id: "mushroom-sprout-birth",
      kind: "evolution.pattern-birth",
      inheritableScore: 0,
      parentScope: "essence",
      // Les deux parents sont derrière la case à naître, l'un après l'autre.
      offsets: [scaleOffset(behind, 1), scaleOffset(behind, 2)],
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
  ];
}

/** Les comportements intégrés d'une partie sur ce type de grille. */
export const builtinBehaviorsOf = byGridKind(builtinBehaviors);

/** Les comportements intégrés sur une grille carrée, celle par défaut. */
export const BUILTIN_BEHAVIOR_DEFINITIONS: ReadonlyArray<BehaviorDefinition> =
  builtinBehaviorsOf(DEFAULT_GRID_KIND);
