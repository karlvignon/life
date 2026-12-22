import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  installMapExtractionResources,
  installMapSimulationResources,
} from "./Resources/installMapResources";
import { CameraInputSystem } from "./Systems/CameraInput.system";
import { ClearMapSystem } from "./Systems/ClearMap.system";
import { DebugOverlayExtractionSystem } from "./Systems/DebugOverlayExtraction.system";
import { GridLayoutSystem } from "./Systems/GridLayout.system";
import { HoverInputSystem } from "./Systems/HoverInput.system";
import { MapExtractionSystem } from "./Systems/MapExtraction.system";
import { TileInfoExtractionSystem } from "./Systems/TileInfoExtraction.system";
import {
  DEFAULT_CELL_SIZE,
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_WIDTH,
  type MapConfig,
} from "./Types/Map.type";

/**
 * Grille, index et règles de pose : la part de la carte qui fait autorité.
 * Ne dépend ni de l'affichage ni d'un pointeur.
 */
export function registerMapFeature(
  runtime: GameRuntime,
  config: MapConfig = {},
): void {
  installMapSimulationResources(
    runtime.world,
    config.gridWidth ?? DEFAULT_GRID_WIDTH,
    config.gridHeight ?? DEFAULT_GRID_HEIGHT,
  );
  runtime.addSystem(new ClearMapSystem());
}

/**
 * Part cliente de la carte, toujours sans Pixi : caméra, survol et
 * extractions que lira le rendu. Un serveur ne l'enregistre pas.
 */
export function registerMapExtraction(
  runtime: GameRuntime,
  config: MapConfig = {},
): void {
  installMapExtractionResources(
    runtime.world,
    config.cellSize ?? DEFAULT_CELL_SIZE,
  );
  runtime
    .addSystem(new CameraInputSystem())
    .addSystem(new GridLayoutSystem())
    .addSystem(new HoverInputSystem())
    .addSystem(new MapExtractionSystem())
    .addSystem(new TileInfoExtractionSystem())
    .addSystem(new DebugOverlayExtractionSystem());
}

export { installMapResources } from "./Resources/installMapResources";
export type {
  PlacementCell,
  PlacementRequest,
  PlacementResult,
  PlacementTemplate,
} from "./Types/Placement.type";
export { MapExtractionResource } from "./Resources/MapExtraction.resource";
export { MapDebugOverlaysResource } from "./Resources/MapDebugOverlays.resource";
export { HoveredGridCellResource } from "./Resources/HoveredGridCell.resource";
export { TileInfoExtractionResource } from "./Resources/TileInfoExtraction.resource";
export { MapViewportResource } from "./Resources/MapViewport.resource";
export { MapCameraResource } from "./Resources/MapCamera.resource";
export { placeCells } from "./Storage/CellPlacement";
export {
  MapFacts,
  MapUiEvents,
  type MapFactMap,
  type MapIntentMap,
} from "./Resources/MapEvents.resource";
export { screenToGrid } from "./Utilities/Viewport";
export {
  validateSeeding,
  type PlacementRejection,
} from "./Utilities/PlacementRules";
export type { MapConfig, MapViewConfig } from "./Types/Map.type";
export { MAP_SYSTEMS } from "./SystemNames";
