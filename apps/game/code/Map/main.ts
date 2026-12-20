import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { StageResource } from "../Core/Runtime/RuntimeResources";
import { createUiLayer } from "../Core/Rendering/UiLayer";
import { ChunkRenderDebugRenderer } from "./Rendering/ChunkRenderDebug.renderer";
import { ChunkRenderFlashes } from "./Rendering/ChunkRenderFlashes";
import { MapRenderer } from "./Rendering/Map.renderer";
import { ReproductibilityMapRenderer } from "./Rendering/ReproductibilityMap.renderer";
import { SeedRangeMapRenderer } from "./Rendering/SeedRangeMap.renderer";
import { TileInfoRenderer } from "./Rendering/TileInfo.renderer";
import { installMapResources } from "./Resources/installMapResources";
import {
  MapOverlayLayerResource,
  MapViewResource,
} from "./Resources/MapView.resource";
import { MapViewportResource } from "./Resources/MapViewport.resource";
import { CameraInputSystem } from "./Systems/CameraInput.system";
import { ClearMapSystem } from "./Systems/ClearMap.system";
import { DebugOverlayExtractionSystem } from "./Systems/DebugOverlayExtraction.system";
import { DebugOverlayRenderSystem } from "./Systems/DebugOverlayRender.system";
import { DespawnCellSystem } from "./Systems/DespawnCell.system";
import { GridLayoutSystem } from "./Systems/GridLayout.system";
import { HoverInputSystem } from "./Systems/HoverInput.system";
import { MapExtractionSystem } from "./Systems/MapExtraction.system";
import { MapRenderSystem } from "./Systems/MapRender.system";
import { ModifierExpirationSystem } from "./Systems/ModifierExpiration.system";
import { PlacementSystem } from "./Systems/Placement.system";
import { SpawnCellSystem } from "./Systems/SpawnCell.system";
import { TileInfoExtractionSystem } from "./Systems/TileInfoExtraction.system";
import { TileInfoRenderSystem } from "./Systems/TileInfoRender.system";
import {
  DEFAULT_CELL_SIZE,
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_WIDTH,
  type MapConfig,
  type MapViewConfig,
} from "./Types/Map.type";

/**
 * Grille, index et systèmes de la carte. Indépendant de l'affichage : la
 * carte a une taille fixe quelle que soit la fenêtre, et les extractions sont
 * produites même sans renderer.
 */
export function registerMapFeature(
  runtime: GameRuntime,
  config: MapConfig = {},
): void {
  installMapResources(
    runtime.world,
    config.gridWidth ?? DEFAULT_GRID_WIDTH,
    config.gridHeight ?? DEFAULT_GRID_HEIGHT,
    config.cellSize ?? DEFAULT_CELL_SIZE,
  );
  runtime
    .addSystem(new CameraInputSystem())
    .addSystem(new GridLayoutSystem())
    .addSystem(new HoverInputSystem())
    .addSystem(new ModifierExpirationSystem())
    .addSystem(new SpawnCellSystem())
    .addSystem(new DespawnCellSystem())
    .addSystem(new PlacementSystem())
    .addSystem(new ClearMapSystem())
    .addSystem(new MapExtractionSystem())
    .addSystem(new TileInfoExtractionSystem())
    .addSystem(new DebugOverlayExtractionSystem());
}

/** Renderers PixiJS de la carte ; à enregistrer avant les autres vues. */
export function registerMapView(
  runtime: GameRuntime,
  config: MapViewConfig = {},
): void {
  const world = runtime.world;
  const stage = world.resources.get(StageResource);
  const { cellSize } = world.resources.get(MapViewportResource);

  const grid = new MapRenderer(cellSize);
  // Un clic sur la carte doit avoir une cible, même sans cellule vivante.
  grid.eventMode = "static";
  stage.addChildAt(grid, 0);

  const reproductibility = new ReproductibilityMapRenderer(cellSize);
  const seedRange = new SeedRangeMapRenderer(cellSize);
  const chunkDebug = new ChunkRenderDebugRenderer(cellSize);
  reproductibility.visible = false;
  seedRange.visible = false;
  chunkDebug.visible = false;
  grid.getOverlayLayer().addChild(reproductibility, seedRange, chunkDebug);

  const tileInfoLayer = createUiLayer(runtime, "tileInfoLayer");
  const tileInfo = new TileInfoRenderer(config.tileInfoLayout);
  tileInfoLayer.addChild(tileInfo);

  runtime
    .addResource(MapViewResource, {
      grid,
      tileInfoLayer,
      tileInfo,
      reproductibility,
      seedRange,
      chunkDebug,
      chunkFlashes: new ChunkRenderFlashes(),
      renderedTileInfoRevision: -1,
      renderedOverlaysRevision: -1,
      renderedScreenRevision: -1,
    })
    .addResource(MapOverlayLayerResource, grid.getOverlayLayer())
    .addSystem(new MapRenderSystem())
    .addSystem(new DebugOverlayRenderSystem())
    .addSystem(new TileInfoRenderSystem())
    .addDisposable(() => {
      grid.destroyGrid();
      stage.removeChild(grid);
      grid.destroy({ children: true });
    });
}

export { SpawnCellSystem } from "./Systems/SpawnCell.system";
export { DespawnCellSystem } from "./Systems/DespawnCell.system";
export { PlacementSystem } from "./Systems/Placement.system";
export { ClearMapSystem } from "./Systems/ClearMap.system";
export { GridLayoutSystem } from "./Systems/GridLayout.system";
export { CameraInputSystem } from "./Systems/CameraInput.system";
export { HoverInputSystem } from "./Systems/HoverInput.system";
export { MapExtractionSystem } from "./Systems/MapExtraction.system";
export { TileInfoExtractionSystem } from "./Systems/TileInfoExtraction.system";
export { DebugOverlayExtractionSystem } from "./Systems/DebugOverlayExtraction.system";
export { ModifierExpirationSystem } from "./Systems/ModifierExpiration.system";
export { installMapResources } from "./Resources/installMapResources";
export { GridResource, GridState } from "./Resources/Grid.resource";
export {
  SpatialIndex,
  SpatialIndexResource,
} from "./Resources/SpatialIndex.resource";
export {
  MapRevision,
  MapRevisionResource,
} from "./Resources/MapRevision.resource";
export {
  MapChangeBuffer,
  MapChangeBufferResource,
} from "./Resources/MapChangeBuffer.resource";
export {
  MapCommandQueue,
  MapCommandQueueResource,
  type MapCommand,
  type PlacementTemplate,
} from "./Resources/MapCommandQueue.resource";
export { MapExtractionResource } from "./Resources/MapExtraction.resource";
export { MapDebugOverlaysResource } from "./Resources/MapDebugOverlays.resource";
export { HoveredGridCellResource } from "./Resources/HoveredGridCell.resource";
export { TileInfoExtractionResource } from "./Resources/TileInfoExtraction.resource";
export { MapCycleResource } from "./Resources/MapCycle.resource";
export {
  MapViewportResource,
  type MapViewport,
} from "./Resources/MapViewport.resource";
export {
  MapCameraResource,
  type MapCamera,
} from "./Resources/MapCamera.resource";
export {
  MapOverlayLayerResource,
  MapViewResource,
} from "./Resources/MapView.resource";
export { ModifierIndexResource } from "./Resources/ModifierIndex.resource";
export { screenToGrid } from "./Utilities/Viewport";
export { collectSeedRangeCoverage } from "./Utilities/SeedRange";
export {
  validatePlacement,
  validateSeeding,
  type PlacementRejection,
} from "./Utilities/PlacementRules";
export type {
  LivingCellData,
  LivingCellSnapshot,
} from "./Types/LivingCell.type";
export {
  livingCellEntities,
  livingCellEntitiesByEssence,
  livingCellEntitiesByTeam,
  livingCellEntitiesInArea,
} from "./Storage/LivingCellQueries";
export { extractLivingCellSnapshot } from "./Storage/LivingCellStorage";
export {
  DEFAULT_CELL_SIZE,
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_WIDTH,
  DEFAULT_TILE_INFO_UI_LAYOUT,
} from "./Types/Map.type";
export type {
  MapConfig,
  MapViewConfig,
  TileInfoUiLayoutConfig,
} from "./Types/Map.type";
export type { TileInfoView } from "./Types/TileInfo.type";
export type { CellOffset } from "./Types/Grid.type";
