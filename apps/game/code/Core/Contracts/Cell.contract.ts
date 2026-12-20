import type { EssenceId } from "@/shared/contracts/Essence";
import type { CellIndex, GridBounds } from "@/shared/contracts/Grid";
import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId } from "@/shared/contracts/Team";
import type { WeatherSnapshot } from "@/shared/contracts/Weather";
import { defineComponent, defineResource } from "../ECS/ComponentType";
import type { CommandBuffer } from "../ECS/CommandBuffer";
import type { EntityId } from "../ECS/EntityId";
import type { World } from "../ECS/World";

export interface LivingCellComponent {
  readonly alive: true;
}

export interface GridPositionComponent {
  readonly x: number;
  readonly y: number;
}

export interface OwnershipComponent {
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
}

export interface VitalityComponent {
  life: number;
  maximumLife: number;
}

export interface ReproductionComponent {
  points: number;
}

export interface RotationComponent {
  readonly degrees: number;
}

export interface LifeIdentityComponent {
  readonly lifeId: string;
}

export const LivingCellComponentType =
  defineComponent<LivingCellComponent>("core.living-cell");
export const GridPositionComponentType =
  defineComponent<GridPositionComponent>("core.grid-position");
export const OwnershipComponentType =
  defineComponent<OwnershipComponent>("core.ownership");
export const VitalityComponentType =
  defineComponent<VitalityComponent>("core.vitality");
export const ReproductionComponentType =
  defineComponent<ReproductionComponent>("core.reproduction");
export const RotationComponentType =
  defineComponent<RotationComponent>("core.rotation");
export const LifeIdentityComponentType =
  defineComponent<LifeIdentityComponent>("core.life-identity");

export interface LivingCellData {
  readonly x: number;
  readonly y: number;
  readonly essenceId: EssenceId;
  readonly life: number;
  readonly maximumLife: number;
  readonly reproductionPoints: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
  readonly rotationDegrees?: number;
  readonly behaviors?: ReadonlyArray<{
    readonly behaviorId: string;
    readonly inheritanceRemaining: number;
    readonly state?: Readonly<Record<string, unknown>>;
  }>;
  readonly behaviorIds?: ReadonlyArray<string>;
  readonly lifeId?: string;
  readonly lifecycleCause?: "placement" | "simulation" | "hook";
}

export interface LivingCellSnapshot extends Required<
  Omit<
    LivingCellData,
    | "behaviors"
    | "behaviorIds"
    | "rotationDegrees"
    | "lifeId"
    | "lifecycleCause"
  >
> {
  readonly entityId: EntityId;
  readonly rotationDegrees: number;
  readonly behaviorIds: ReadonlyArray<string>;
  readonly behaviors: ReadonlyArray<{
    readonly behaviorId: string;
    readonly inheritanceRemaining: number;
    readonly state?: Readonly<Record<string, unknown>>;
  }>;
  readonly lifeId: string;
}

export interface CellGridAccess extends GridBounds {
  contains(x: number, y: number): boolean;
  resize(width: number, height: number): void;
}

export interface CellSpatialAccess {
  readonly size: number;
  hasCell(index: CellIndex): boolean;
  getByIndex(index: CellIndex): EntityId | undefined;
  getAt(x: number, y: number, width: number): EntityId | undefined;
  getIndex(entity: EntityId): CellIndex | undefined;
  bind(index: CellIndex, entity: EntityId): void;
  unbindEntity(entity: EntityId): CellIndex | undefined;
  rebuild(
    cells: ReadonlyArray<readonly [EntityId, GridPositionComponent]>,
    width: number,
  ): void;
}

export interface CellCommandGateway {
  spawn(world: World, commands: CommandBuffer, data: LivingCellData): EntityId;
  despawn(world: World, commands: CommandBuffer, entity: EntityId): boolean;
}

export interface SimulationCycleState {
  current: number;
}

export interface CellRevision {
  readonly current: number;
  increment(): number;
}

export interface EnvironmentalModifierRecord {
  readonly key: string;
  readonly property: "degrees" | "windStrength";
  readonly mode: "absolute" | "proportional";
  readonly value: number;
  readonly sourceLifeId: string;
  /** Auteur du modificateur au moment de sa création, pour l'affichage. */
  readonly sourceEssenceId: EssenceId;
  readonly sourceX: number;
  readonly sourceY: number;
}

export interface CellModifierStore {
  get(index: CellIndex): ReadonlyArray<EnvironmentalModifierRecord>;
  add(
    index: CellIndex,
    modifier: EnvironmentalModifierRecord,
    options?: Readonly<{
      expiresAfterCycle?: number | null;
      sourceLifeId?: string;
    }>,
  ): void;
  remove(index: CellIndex, key: string, sourceLifeId?: string): void;
  removeSource(sourceLifeId: string): void;
  expireBeforeCycle(currentCycle: number): void;
  clear(): void;
}

/** Case dont l'apparence a changé : naissance, mort ou variation de vie. */
export interface CellVisualChange {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  readonly essenceId: EssenceId | null;
}

/**
 * Journal des cases à redessiner, vidé par l'extraction de rendu. Toute
 * règle qui modifie l'apparence d'une cellule y signale sa case.
 */
export interface CellChangeLog {
  readonly size: number;
  push(change: CellVisualChange): void;
  snapshot(): ReadonlyArray<CellVisualChange>;
  drain(): ReadonlyArray<CellVisualChange>;
  clear(): void;
}

/** Comportements de cellule interprétés par les règles de semis. */
export const SEED_RANGE_BEHAVIOR_ID = "seed-range";
export const BLIND_SEEDING_BEHAVIOR_ID = "blind-seeding";

export const CellGridResource =
  defineResource<CellGridAccess>("core.cell-grid");
export const CellSpatialResource = defineResource<CellSpatialAccess>(
  "core.cell-spatial-index",
);
export const CellCommandGatewayResource = defineResource<CellCommandGateway>(
  "core.cell-command-gateway",
);
export const SimulationCycleResource = defineResource<SimulationCycleState>(
  "core.simulation-cycle",
);
export const WeatherSnapshotResource = defineResource<WeatherSnapshot>(
  "core.weather-snapshot",
);
export const CellModifierStoreResource = defineResource<CellModifierStore>(
  "core.cell-modifier-store",
);
export const CellRevisionResource =
  defineResource<CellRevision>("core.cell-revision");
export const CellChangeLogResource = defineResource<CellChangeLog>(
  "core.cell-change-log",
);
