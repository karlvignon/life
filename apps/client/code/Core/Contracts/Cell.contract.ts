import type { BehaviorInstance } from "@/shared/content/behaviors";
import type { EssenceId } from "@/shared/content/essences";
import type {
  CellIndex,
  GridRotation,
  GridBounds,
  MapGrid,
} from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";
import {
  defineComponent,
  defineResource,
  defineTag,
} from "../ECS/ComponentType";
import type { CommandBuffer } from "../ECS/CommandBuffer";
import type { EntityId } from "../ECS/EntityId";
import type { World } from "../ECS/World";

/**
 * Contrat de la cellule vivante, partagé par Map, Plants, Attributes et Cards.
 * Core ne possède que les clés : le sens et l'écriture appartiennent aux
 * features ci-dessous.
 *
 * | Clé                    | Propriétaire | Écrivain                                   |
 * | ---------------------- | ------------ | ------------------------------------------ |
 * | `LivingCellTag`        | Map          | gateway de cellule (apparition, disparition) |
 * | `GridPosition`         | Map          | gateway, fixé à l'apparition               |
 * | `Ownership`            | Map          | gateway ; réplication d'une case reprise   |
 * | `Rotation`             | Map          | gateway ; réplication d'une case reprise   |
 * | `LifeIdentity`         | Map          | gateway, fixé à l'apparition               |
 * | `Vitality`             | Attributes   | `restoreCellAttributeBases` (bases `life`…) |
 * | `Reproduction`         | Attributes   | `restoreCellAttributeBases`                |
 * | `CellGrid`             | Map          | fixé au lancement                          |
 * | `CellSpatial`          | Map          | gateway                                    |
 * | `CellCommandGateway`   | Map          | service : seul chemin d'apparition et de disparition |
 * | `CellRevision`         | Map          | signalement, à chaque cellule changée      |
 * | `CellChangeLog`        | Map          | signalement ; vidé par l'extraction de rendu |
 *
 * Sur le client, tout écrivain agit pour la réplication
 * (`net.replication-apply`) : les règles sont sur le serveur.
 *
 * `lifeId` est l'identité stable d'une cellule ; `EntityId` n'est qu'un
 * identifiant local au monde ECS.
 */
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

/** Marque une entité comme cellule vivante de la carte. */
export const LivingCellTag = defineTag("core.living-cell");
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

/**
 * État complet d'une cellule, tel que l'autorité l'envoie à une réplique et
 * tel qu'on le compare d'une machine à l'autre. Donnée seule : aucune
 * référence au monde ECS, `lifeId` pour identité.
 */
export interface CellRecord {
  readonly x: number;
  readonly y: number;
  readonly lifeId: string;
  readonly essenceId: EssenceId;
  readonly life: number;
  readonly maximumLife: number;
  readonly reproductionPoints: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
  readonly rotationDegrees: number;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly bornAtCycle: number;
}

/** Cellules qui ont changé, et cases qui se sont vidées. */
export interface CellChanges {
  /** Cellules apparues ou modifiées, dans leur état complet. */
  readonly upserts: ReadonlyArray<CellRecord>;
  /** Index (`packIndex`) des cases qui n'ont plus de cellule. */
  readonly removed: ReadonlyArray<CellIndex>;
}

export interface CellGridAccess extends GridBounds {
  /**
   * La grille de la carte : ce par quoi passe tout calcul qui dépend de la
   * forme des cases (voisines, distance, portée, rotation).
   */
  readonly geometry: MapGrid<GridRotation>;
  contains(x: number, y: number): boolean;
}

export interface CellSpatialAccess {
  readonly size: number;
  hasCell(index: CellIndex): boolean;
  getByIndex(index: CellIndex): EntityId | undefined;
  getAt(x: number, y: number, width: number): EntityId | undefined;
  getIndex(entity: EntityId): CellIndex | undefined;
  bind(index: CellIndex, entity: EntityId): void;
  unbindEntity(entity: EntityId): CellIndex | undefined;
}

export interface CellCommandGateway {
  restore(world: World, commands: CommandBuffer, record: CellRecord): EntityId;
  despawn(world: World, commands: CommandBuffer, entity: EntityId): boolean;
}

export interface CellRevision {
  readonly current: number;
  increment(): number;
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

export const CellGridResource =
  defineResource<CellGridAccess>("core.cell-grid");
export const CellSpatialResource = defineResource<CellSpatialAccess>(
  "core.cell-spatial-index",
);
export const CellCommandGatewayResource = defineResource<CellCommandGateway>(
  "core.cell-command-gateway",
);
export const CellRevisionResource =
  defineResource<CellRevision>("core.cell-revision");
export const CellChangeLogResource = defineResource<CellChangeLog>(
  "core.cell-change-log",
);
