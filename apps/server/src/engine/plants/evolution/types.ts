import {
  defaultBirthShapeOf,
  type BirthShapeId,
} from "@/shared/content/birthShapes";
import type { EssenceId } from "@/shared/content/essences";
import type { CellIndex, CellOffset, MapGrid } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";
import type {
  BehaviorInstance,
  BehaviorState,
} from "@/shared/content/behaviors";

/**
 * Données échangées entre les étapes d'un pas d'évolution : instantané des
 * cellules, générations proposées, naissances acceptées. Aucune règle ici.
 */

export interface EvolutionCellSnapshot {
  readonly index: CellIndex;
  readonly essenceId: EssenceId;
  readonly reproductionPoints: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  /** Cycle où la cellule est née, ou a été posée. */
  readonly bornAtCycle: number;
  /** Cycle où elle atteint sa taille adulte ; celui de sa naissance si sa
   * famille ne pousse pas. */
  readonly adultAtCycle: number;
}

/** L'état qu'une règle donne à un comportement du nouveau-né. */
export interface BirthBehaviorState {
  readonly behaviorId: string;
  readonly state: Readonly<BehaviorState>;
}

export interface EvolutionBirth {
  readonly index: CellIndex;
  readonly parentIndices: ReadonlyArray<CellIndex>;
  /**
   * État d'un comportement du nouveau-né quand la règle de sa naissance le
   * décide elle-même, au lieu de le déduire de celui du parent : une course
   * dont la tête vient de prendre un cap, par exemple. Les parents, eux,
   * perdent cet état : il passe au nouveau-né.
   */
  readonly behaviorState?: Readonly<BirthBehaviorState>;
  /**
   * Cases, relatives à chaque parent, où il fait un rejeton si cette naissance
   * est acceptée (`resolveOffshoots`). Absent : la naissance reste seule.
   */
  readonly offshoots?: ReadonlyArray<Readonly<CellOffset>>;
}

/** Le waypoint d'un joueur, tel qu'une règle d'évolution le lit. */
export interface EvolutionWaypoint {
  readonly index: CellIndex;
  /** Numéro de sa pose : il change à chaque fois qu'il est posé ou déplacé. */
  readonly revision: number;
}

export interface EssenceGeneration {
  readonly essenceId: EssenceId;
  readonly teamId: TeamId;
  readonly inputIndices: ReadonlySet<CellIndex>;
  readonly outputIndices: ReadonlySet<CellIndex>;
  readonly births: ReadonlyArray<EvolutionBirth>;
}

export interface AcceptedBirth extends EvolutionBirth {
  readonly essenceId: EssenceId;
  readonly teamId: TeamId;
  readonly playerId: PlayerId;
  readonly parentContributions: ReadonlyArray<{
    readonly index: CellIndex;
    readonly paidPoints: number;
  }>;
}

export interface BirthCompetitionResult {
  readonly acceptedBirths: ReadonlyMap<CellIndex, AcceptedBirth>;
  readonly reproductionCosts: ReadonlyMap<CellIndex, number>;
  readonly remainingReproduction: ReadonlyMap<CellIndex, number>;
}

export interface EvolutionSnapshot {
  /** La grille du plateau : voisines, case atteinte par un décalage. */
  readonly grid: MapGrid;
  readonly cycle: number;
  readonly cells: ReadonlyArray<EvolutionCellSnapshot>;
  /** Waypoint de chaque joueur qui en a posé un. */
  readonly waypoints: ReadonlyMap<PlayerId, Readonly<EvolutionWaypoint>>;
}

/** Règles propres à la partie en cours, lues au moment du calcul. */
export interface EvolutionRules {
  /** Forme de naissance de la famille, ou undefined si elle n'en suit aucune. */
  birthShapeOf(familyId: string): BirthShapeId | undefined;
}

export const DEFAULT_EVOLUTION_RULES: EvolutionRules = Object.freeze({
  birthShapeOf: defaultBirthShapeOf,
});
