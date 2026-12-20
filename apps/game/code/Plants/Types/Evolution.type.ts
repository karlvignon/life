import type {
  CellIndex,
  CellRotation as PlaceableRotation,
  GridBounds,
} from "@/shared/contracts/Grid";
import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId } from "@/shared/contracts/Team";
import type {
  Essence,
  EssenceBirth,
} from "../Components/Essences/Essence.component";
import type { TileBehavior } from "../Components/Behaviors/TileBehavior.component";

export interface LivingCellReference {
  readonly index: CellIndex;
  readonly essence: Essence;
}

export interface LivingCellEntry extends LivingCellReference {
  readonly reproducibility: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
  readonly rotation?: PlaceableRotation;
  readonly behaviors?: ReadonlyArray<TileBehavior>;
}

export interface BirthParentContribution {
  readonly index: CellIndex;
  readonly paidPoints: number;
}

export interface EssenceGeneration {
  readonly essence: Essence;
  readonly teamId: TeamId;
  readonly inputIndices: ReadonlySet<CellIndex>;
  readonly outputIndices: ReadonlyArray<CellIndex>;
  readonly outputSet: ReadonlySet<CellIndex>;
  readonly births?: ReadonlyArray<EssenceBirth>;
}

export interface AcceptedBirth {
  readonly index: CellIndex;
  readonly essence: Essence;
  readonly teamId: TeamId;
  readonly playerId: PlayerId;
  readonly parentIndices: ReadonlyArray<CellIndex>;
  readonly parentContributions: ReadonlyArray<BirthParentContribution>;
  readonly rotation: PlaceableRotation;
}

export interface EvolutionInput {
  readonly bounds: GridBounds;
  readonly living: ReadonlyArray<LivingCellEntry>;
  readonly currentCycle: number;
  readonly essenceOrder: ReadonlyArray<Essence>;
}

export interface EvolutionOutput {
  readonly nextLiving: ReadonlyMap<CellIndex, Essence>;
  readonly reproductionCosts: ReadonlyMap<CellIndex, number>;
  readonly newbornReproducibility: ReadonlyMap<CellIndex, number>;
  readonly newbornPlayerIds: ReadonlyMap<CellIndex, PlayerId>;
  readonly newbornParentContributions: ReadonlyMap<
    CellIndex,
    ReadonlyArray<BirthParentContribution>
  >;
  readonly newbornRotations: ReadonlyMap<CellIndex, PlaceableRotation>;
}
