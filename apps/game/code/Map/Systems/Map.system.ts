import { Application, Container, Rectangle } from "pixi.js";
import type { WeatherSnapshot } from "@/shared/contracts/Weather";
import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamResolver } from "@/shared/contracts/Team";
import type { CellBehaviorDefinition } from "@/shared/contracts/Behavior";
import { CARD_DEFINITIONS } from "@/shared/cards/Card.catalog";
import { MapComponent } from "../Components/Map.component";
import { MapRenderer } from "../Rendering/Map.renderer";
import { TileInfoRenderer } from "../Rendering/TileInfo.renderer";
import type { CellChangeSet } from "../Components/CellChangeSet.component";
import { Placeable } from "../../Cards/Model/Placeable";
import {
  computeGridSize,
  DEFAULT_CELL_SIZE,
  type MapConfig,
  type TileSnapshot,
} from "../Types/Map.type";
import { BehaviorInheritanceComponent } from "../../Plants/Components/Behaviors/BehaviorInheritance.component";
import { deserializeLegacyBehaviors } from "../../Plants/Factories/LegacyBehaviorAdapter";
import { essenceCatalog } from "../../Plants/Components/Essences/EssenceCatalog.component";
import { MapDebugSystem } from "./MapDebug.system";
import { MapInputSystem } from "./MapInput.system";
import { MapRenderSystem } from "./MapRender.system";
import type { World } from "../../Core/ECS/World";
import { installMapResources } from "../Resources/installMapResources";
import { GridResource } from "../Resources/Grid.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import {
  queueDespawnLivingCell,
  queueSpawnLivingCell,
  extractLivingCellSnapshot,
} from "../Storage/LivingCellStorage";
import { livingCellEntities } from "../Storage/LivingCellQueries";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { VitalityComponentType } from "../Components/Vitality.component";
import { ReproductionComponentType } from "../Components/Reproduction.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { RotationComponentType } from "../Components/Rotation.component";
import {
  BehaviorSetComponentType,
  createBehaviorSet,
  serializeLegacyBehaviors,
} from "../Components/BehaviorSet.component";
import { LifeIdentityComponentType } from "../Components/LifeIdentity.component";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { ResizeGridSystem } from "./ResizeGrid.system";
import { MapCycleResource } from "../Resources/MapCycle.resource";
import { WeatherSnapshotResource } from "../../Core/Contracts/Cell.contract";

const LEGACY_BEHAVIOR_DEFINITIONS = new Map<
  string,
  Readonly<CellBehaviorDefinition>
>();
for (const definition of CARD_DEFINITIONS.flatMap(
  ({ behaviors }) => behaviors ?? [],
)) {
  const id =
    definition.type === "lifecycle-effects" ||
    definition.type === "formation-heal"
      ? definition.id
      : definition.type;
  LEGACY_BEHAVIOR_DEFINITIONS.set(id, definition);
}

export class MapSystem {
  private readonly app: Application;
  private readonly stage: Container;
  private readonly uiRoot: Container;
  private readonly cellSize: number;
  private readonly debugController: MapDebugSystem;

  private model: MapComponent | null = null;
  private mapView: MapRenderer | null = null;
  private renderController: MapRenderSystem | null = null;
  private inputController: MapInputSystem | null = null;
  private readonly tileInfoUi: TileInfoRenderer;
  private seeded = false;

  private tileInfoDirty = false;
  private lastSyncedEcsRevision = -1;

  private readonly onResize = (): void => {
    this.layout();
  };

  constructor(
    app: Application,
    config: MapConfig = {},
    private readonly teamResolver?: TeamResolver,
    private readonly ecsWorld?: World,
  ) {
    this.app = app;
    this.stage = app.stage;
    this.cellSize = config.cellSize ?? DEFAULT_CELL_SIZE;
    this.debugController = new MapDebugSystem(this.cellSize);
    this.uiRoot = new Container();
    this.uiRoot.label = "uiRoot";
    this.stage.addChild(this.uiRoot);

    this.tileInfoUi = new TileInfoRenderer(config.tileInfoLayout);
    this.uiRoot.addChild(this.tileInfoUi);

    this.layout();
    requestAnimationFrame(() => {
      this.layout();
    });
    window.addEventListener("resize", this.onResize);
  }

  update(dtMs: number): void {
    this.debugController.update(dtMs);
  }

  step(currentCycle: number, weather: Readonly<WeatherSnapshot>): void {
    if (!this.model) {
      return;
    }

    if (this.ecsWorld) {
      this.ecsWorld.resources.get(MapCycleResource).current = currentCycle;
    }
    const changes = this.model.step(currentCycle, weather);
    this.syncEcsChanges(changes);
    this.queueDelta(changes);
    this.tileInfoDirty = this.inputController?.getHoveredPosition() !== null;
    this.debugController.markMapChanged();
  }

  prepareSimulationCycle(
    currentCycle: number,
    weather: Readonly<WeatherSnapshot>,
  ): void {
    if (!this.ecsWorld) {
      this.step(currentCycle, weather);
      return;
    }
    this.ecsWorld.resources.get(MapCycleResource).current = currentCycle;
    this.ecsWorld.resources.set(
      WeatherSnapshotResource,
      Object.freeze({ ...weather }),
    );
  }

  /** Projette le World ECS vers le modèle de rendu historique, sans simuler. */
  syncFromEcsWorld(): void {
    if (!this.ecsWorld || !this.model) return;
    const revision = this.ecsWorld.resources.get(MapRevisionResource).current;
    if (revision === this.lastSyncedEcsRevision) return;
    const snapshots = livingCellEntities(this.ecsWorld).map((entity) => {
      const snapshot = extractLivingCellSnapshot(this.ecsWorld!, entity);
      return {
        x: snapshot.x,
        y: snapshot.y,
        alive: true,
        essence: essenceCatalog.get(snapshot.essenceId),
        data: {
          life: snapshot.life,
          maximumLife: snapshot.maximumLife,
          reproducibility: snapshot.reproductionPoints,
        },
        provenance: {
          kind: "simulation-birth" as const,
          playerId: snapshot.playerId,
        },
        behaviors: deserializeLegacyBehaviors(snapshot.behaviors, (id) =>
          LEGACY_BEHAVIOR_DEFINITIONS.get(id),
        ),
        rotation: snapshot.rotationDegrees as 0 | 90 | 180 | 270,
        lifeId: snapshot.lifeId,
      };
    });
    const changes = this.model.setLivingCells(snapshots);
    this.queueDelta(changes);
    this.tileInfoDirty = this.inputController?.getHoveredPosition() !== null;
    this.debugController.markMapChanged();
    this.lastSyncedEcsRevision = revision;
  }

  render(): void {
    if (!this.mapView || !this.model || !this.renderController) {
      return;
    }

    this.debugController.flash(this.renderController.render());
    this.debugController.render(this.model);

    if (this.tileInfoDirty) {
      this.showTileInfo(this.inputController?.getHoveredPosition() ?? null);
      this.tileInfoDirty = false;
    }
  }

  needsRender(): boolean {
    return (
      (this.renderController?.needsRender() ?? false) ||
      this.debugController.needsRender() ||
      this.tileInfoDirty
    );
  }

  setChunkRenderDebugEnabled(enabled: boolean): void {
    this.debugController.setChunkEnabled(enabled);
  }

  setReproductibilityMapEnabled(enabled: boolean): void {
    this.debugController.setReproductibilityEnabled(enabled);
  }

  setSeedRangeMapEnabled(enabled: boolean): void {
    this.debugController.setSeedRangeEnabled(enabled);
  }

  setSeedRangePlayer(playerId: PlayerId): void {
    this.debugController.setSeedRangePlayer(playerId);
  }

  setTeamColorsEnabled(enabled: boolean): void {
    if (this.model) {
      this.renderController?.setTeamColorsEnabled(
        enabled,
        this.model,
        this.cellSize,
      );
    }
  }

  getOverlayLayer(): Container | null {
    return this.mapView?.getOverlayLayer() ?? null;
  }

  getUiRoot(): Container {
    return this.uiRoot;
  }

  getCellSize(): number {
    return this.cellSize;
  }

  getTileSnapshot(x: number, y: number): Readonly<TileSnapshot> | null {
    return this.model?.getTile(x, y)?.toSnapshot() ?? null;
  }

  screenToGrid(
    globalX: number,
    globalY: number,
  ): { x: number; y: number } | null {
    return this.mapView?.screenToGrid(globalX, globalY) ?? null;
  }

  canPlacePlaceable(placeable: Placeable, playerId: PlayerId): boolean {
    return (
      this.model?.canSeedCells(
        placeable.getWorldCells(),
        placeable.getEssence(),
        playerId,
        placeable.getBehaviors(),
      ) ?? false
    );
  }

  placePlaceable(placeable: Placeable, playerId: PlayerId): boolean {
    if (!this.model || !this.canPlacePlaceable(placeable, playerId)) {
      return false;
    }

    const changes = this.model.seedCells(
      placeable.getWorldCells(),
      placeable.getEssence(),
      playerId,
      placeable.getBehaviors(),
      placeable.getRotation(),
    );
    this.syncEcsChanges(changes);
    this.queueDelta(changes);
    this.tileInfoDirty = this.inputController?.getHoveredPosition() !== null;
    this.debugController.markMapChanged();
    return true;
  }

  clearMap(): void {
    if (!this.model) {
      return;
    }

    const changes = this.model.clearLivingCells();
    this.syncEcsChanges(changes);
    this.queueDelta(changes);
    this.tileInfoDirty = this.inputController?.getHoveredPosition() !== null;
    this.debugController.markMapChanged();
  }

  destroy(): void {
    window.removeEventListener("resize", this.onResize);
    this.inputController?.destroy();
    this.inputController = null;
    this.debugController.destroy();

    if (this.mapView) {
      this.mapView.destroyGrid();
      this.stage.removeChild(this.mapView);
      this.mapView.destroy({ children: true });
      this.mapView = null;
    }

    this.tileInfoUi.destroy({ children: true });
    this.uiRoot.removeChild(this.tileInfoUi);
    this.uiRoot.destroy({ children: true });
    this.stage.removeChild(this.uiRoot);
    this.model = null;
    this.renderController = null;
  }

  private showTileInfo(
    position: Readonly<{ x: number; y: number }> | null,
  ): void {
    this.tileInfoUi.setSnapshot(
      position && this.model
        ? (this.model.getTile(position.x, position.y)?.toSnapshot() ?? null)
        : null,
      position && this.model
        ? this.model.getModifiers(position.x, position.y)
        : [],
    );
  }

  private layout(): void {
    const { gridWidth, gridHeight } = computeGridSize(
      this.app.screen.width,
      this.app.screen.height,
      this.cellSize,
    );

    if (!this.model) {
      this.model = new MapComponent(gridWidth, gridHeight, {
        teamResolver: this.teamResolver,
        behaviorInheritance: new BehaviorInheritanceComponent(),
      });
      if (this.ecsWorld && !this.ecsWorld.resources.has(GridResource)) {
        installMapResources(this.ecsWorld, gridWidth, gridHeight);
      }
      this.mapView = new MapRenderer(this.cellSize);
      this.renderController = new MapRenderSystem(
        this.mapView,
        this.teamResolver,
      );
      this.debugController.attachTo(this.mapView.getOverlayLayer());
      this.inputController = new MapInputSystem(this.mapView, {
        onCellHover: (position) => this.showTileInfo(position),
        onTileLeave: () => this.tileInfoUi.setSnapshot(null),
      });
      this.stage.addChild(this.mapView);
    } else {
      const resizeSnapshot = this.model.resize(gridWidth, gridHeight);
      if (resizeSnapshot) {
        this.syncEcsResize(gridWidth, gridHeight);
        this.queueFullSnapshot();
      }
    }

    this.applyInitialCells();
    this.centerMap();
    this.layoutUiRoot();

    if (!this.renderController?.needsRender()) {
      this.queueFullSnapshot();
    }

    this.render();
  }

  private layoutUiRoot(): void {
    const width = this.app.screen.width;
    const height = this.app.screen.height;

    this.uiRoot.hitArea = new Rectangle(0, 0, width, height);
    this.tileInfoUi.layoutWithinParent({ width, height });
    this.stage.addChild(this.uiRoot);
  }

  private applyInitialCells(): void {
    if (this.seeded || !this.model) {
      return;
    }

    if (this.model.gridWidth === 0 || this.model.gridHeight === 0) {
      return;
    }

    this.seeded = true;
  }

  private centerMap(): void {
    if (!this.mapView || !this.model) {
      return;
    }

    const usedWidth = this.model.gridWidth * this.cellSize;
    const usedHeight = this.model.gridHeight * this.cellSize;

    this.mapView.position.set(
      (this.app.screen.width - usedWidth) / 2,
      (this.app.screen.height - usedHeight) / 2,
    );
  }

  private queueFullSnapshot(): void {
    if (!this.model || !this.renderController) {
      return;
    }
    this.renderController.queueFullSnapshot(this.model, this.cellSize);
    this.debugController.markMapChanged();
  }

  private queueDelta(changeSet: CellChangeSet): void {
    if (!this.model || !this.renderController) {
      return;
    }
    this.renderController.queueDelta(this.model, changeSet);
  }

  /** Maintient l'adaptateur historique et le World sparse strictement alignés. */
  private syncEcsChanges(changeSet: CellChangeSet): void {
    if (!this.ecsWorld || !this.model || changeSet.changes.length === 0) {
      return;
    }
    const world = this.ecsWorld;
    const grid = world.resources.get(GridResource);
    const spatial = world.resources.get(SpatialIndexResource);
    const finalChanges = new Map(
      changeSet.changes.map((change) => [`${change.x},${change.y}`, change]),
    );
    const commands = world.commands();
    try {
      for (const change of finalChanges.values()) {
        const entity = grid.contains(change.x, change.y)
          ? spatial.getAt(change.x, change.y, grid.width)
          : undefined;
        if (!change.alive) {
          if (entity !== undefined) {
            queueDespawnLivingCell(world, commands, entity);
          }
          continue;
        }

        const snapshot = this.model.getTile(change.x, change.y)?.toSnapshot();
        if (
          !snapshot?.alive ||
          !snapshot.essence ||
          !snapshot.data ||
          !snapshot.provenance ||
          !snapshot.lifeId
        ) {
          throw new Error(
            `Living cell (${change.x},${change.y}) has an incomplete snapshot`,
          );
        }
        const teamId =
          this.teamResolver?.getPlayerTeam(snapshot.provenance.playerId)?.id ??
          snapshot.provenance.playerId;
        if (entity === undefined) {
          queueSpawnLivingCell(world, commands, {
            x: snapshot.x,
            y: snapshot.y,
            essenceId: snapshot.essence.id,
            life: snapshot.data.life,
            maximumLife: snapshot.data.maximumLife,
            reproductionPoints: snapshot.data.reproducibility,
            playerId: snapshot.provenance.playerId,
            teamId,
            rotationDegrees: snapshot.rotation,
            behaviors: serializeLegacyBehaviors(snapshot.behaviors),
            lifeId: snapshot.lifeId,
          });
          continue;
        }
        commands
          .addComponent(
            entity,
            EssenceRefComponentType,
            Object.freeze({ essenceId: snapshot.essence.id }),
          )
          .addComponent(entity, VitalityComponentType, {
            life: snapshot.data.life,
            maximumLife: snapshot.data.maximumLife,
          })
          .addComponent(entity, ReproductionComponentType, {
            points: snapshot.data.reproducibility,
          })
          .addComponent(
            entity,
            OwnershipComponentType,
            Object.freeze({
              playerId: snapshot.provenance.playerId,
              teamId,
            }),
          )
          .addComponent(
            entity,
            RotationComponentType,
            Object.freeze({ degrees: snapshot.rotation }),
          )
          .addComponent(
            entity,
            BehaviorSetComponentType,
            createBehaviorSet(serializeLegacyBehaviors(snapshot.behaviors)),
          )
          .addComponent(
            entity,
            LifeIdentityComponentType,
            Object.freeze({ lifeId: snapshot.lifeId }),
          )
          .defer(() => {
            world.resources.get(MapChangeBufferResource).push({
              x: snapshot.x,
              y: snapshot.y,
              alive: true,
              essenceId: snapshot.essence!.id,
            });
            world.resources.get(MapRevisionResource).increment();
          });
      }
      commands.flush();
    } catch (error) {
      commands.discard();
      throw error;
    }
  }

  private syncEcsResize(width: number, height: number): void {
    if (!this.ecsWorld) return;
    const queue = this.ecsWorld.resources.get(MapCommandQueueResource);
    queue.enqueue({ kind: "resize-grid", width, height });
    const commands = this.ecsWorld.commands();
    try {
      new ResizeGridSystem().execute({ world: this.ecsWorld, commands });
      commands.flush();
    } catch (error) {
      commands.discard();
      throw error;
    }
  }
}
