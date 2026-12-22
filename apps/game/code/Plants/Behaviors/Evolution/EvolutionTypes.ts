import {
  defaultBirthShapeOf,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import type { EssenceId } from "@/shared/contracts/Essence";
import type { CellIndex, GridBounds } from "@/shared/contracts/Grid";
import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId } from "@/shared/contracts/Team";
import type { EntityId } from "../../../Core/ECS/EntityId";
import type { BehaviorInstance } from "../../Components/BehaviorSet.component";

/**
 * Données échangées entre les étapes d'un pas d'évolution : instantané des
 * cellules, générations proposées, naissances acceptées. Aucune règle ici.
 */

export interface EvolutionCellSnapshot {
  readonly entityId: EntityId;
  readonly index: CellIndex;
  readonly essenceId: EssenceId;
  readonly reproductionPoints: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
  readonly rotationDegrees: number;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

export interface EvolutionBirth {
  readonly index: CellIndex;
  readonly parentIndices: ReadonlyArray<CellIndex>;
  readonly rotationDegrees: number;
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
  readonly bounds: GridBounds;
  readonly cycle: number;
  readonly cells: ReadonlyArray<EvolutionCellSnapshot>;
}

/** Règles propres à la partie en cours, lues au moment du calcul. */
export interface EvolutionRules {
  /** Forme de naissance de la famille, ou undefined si elle n'en suit aucune. */
  birthShapeOf(familyId: string): BirthShapeId | undefined;
}

export const DEFAULT_EVOLUTION_RULES: EvolutionRules = Object.freeze({
  birthShapeOf: defaultBirthShapeOf,
});
