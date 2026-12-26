import {
  NO_INHERITANCE,
  type CapturableBehaviorDefinition,
  type CellBehaviorDefinition,
  type ScoreBehaviorDefinition,
} from "./behaviors";
import { FIXTURE_SPAWN_CARD } from "./cards/Fixture/spawn.card";
import { seedRangeBehavior } from "./cards/SeedRange";
import type { EssenceId } from "./essences";

/**
 * Fixtures : les cellules que la partie pose elle-même à son lancement, sans
 * carte ni joueur. Chacune dit son essence et les comportements que sa
 * cellule porte dès qu'elle est posée.
 */
export interface FixtureDefinition {
  readonly id: string;
  readonly essenceId: EssenceId;
  readonly behaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>>;
}

/**
 * Point de départ d'un joueur : la même cellule que celle de la carte Spawn,
 * posée pour lui. Elle ouvre sa première portée de semis.
 */
export const SPAWN_FIXTURE: FixtureDefinition = Object.freeze({
  id: "spawn",
  essenceId: "fixture",
  behaviors: FIXTURE_SPAWN_CARD.behaviors,
});

// ------------------------------------------------------------- sacred-tree

export const SACRED_TREE_ESSENCE_ID: EssenceId = "sacred-tree";

/** Cycles d'encerclement de suite qu'il faut pour capturer un sacred-tree. */
export const SACRED_TREE_CAPTURE_CYCLES = 10;

/** Portée de semis qu'un sacred-tree capturé ouvre à son propriétaire. */
export const SACRED_TREE_SEED_RANGE = 8;

/** Points qu'un sacred-tree capturé vaut à son propriétaire. */
export const SACRED_TREE_POINTS = 1;

export const SACRED_TREE_POINT_BEHAVIOR: ScoreBehaviorDefinition =
  Object.freeze({
    id: "sacred-tree-point",
    kind: "cell.score",
    inheritableScore: NO_INHERITANCE,
    points: SACRED_TREE_POINTS,
  });

/**
 * Ce que la capture d'un sacred-tree active : c'est ici qu'on lui ajoute un
 * comportement, sans toucher à la règle de capture.
 */
export const SACRED_TREE_GRANTED_BEHAVIORS: ReadonlyArray<
  Readonly<CellBehaviorDefinition>
> = Object.freeze([
  seedRangeBehavior(SACRED_TREE_SEED_RANGE),
  SACRED_TREE_POINT_BEHAVIOR,
]);

export const SACRED_TREE_CAPTURE_BEHAVIOR: CapturableBehaviorDefinition =
  Object.freeze({
    id: "sacred-tree-capture",
    kind: "cell.capturable",
    inheritableScore: NO_INHERITANCE,
    condition: Object.freeze({
      type: "surrounded",
      cycles: SACRED_TREE_CAPTURE_CYCLES,
    }),
    grants: Object.freeze(SACRED_TREE_GRANTED_BEHAVIORS.map(({ id }) => id)),
  });

/**
 * Arbre sacré : à personne tant qu'il n'est pas capturé, insensible aux
 * dégâts comme un spawn. Le tenir compte pour la victoire.
 */
export const SACRED_TREE_FIXTURE: FixtureDefinition = Object.freeze({
  id: "sacred-tree",
  essenceId: SACRED_TREE_ESSENCE_ID,
  behaviors: Object.freeze([SACRED_TREE_CAPTURE_BEHAVIOR]),
});

/**
 * Comportements que les fixtures portent ou que leur capture active : ils
 * sont au catalogue de toute partie.
 */
export const FIXTURE_BEHAVIORS: ReadonlyArray<
  Readonly<CellBehaviorDefinition>
> = Object.freeze([
  ...SPAWN_FIXTURE.behaviors,
  ...SACRED_TREE_FIXTURE.behaviors,
  ...SACRED_TREE_GRANTED_BEHAVIORS,
]);
