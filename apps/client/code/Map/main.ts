import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { installMapExtractionResources } from "./Resources/installMapResources";
import { MapOrbitResource } from "./Resources/MapOrbit.resource";
import { MapCameraResource } from "./Resources/MapCamera.resource";
import { CameraInputSystem } from "./Systems/CameraInput.system";
import { DebugOverlayExtractionSystem } from "./Systems/DebugOverlayExtraction.system";
import { GridLayoutSystem } from "./Systems/GridLayout.system";
import { HoverInputSystem } from "./Systems/HoverInput.system";
import { MapExtractionSystem } from "./Systems/MapExtraction.system";
import { OrbitCameraInputSystem } from "./Systems/OrbitCameraInput.system";
import { SeedRangeExtractionSystem } from "./Systems/SeedRangeExtraction.system";
import { SporesExtractionSystem } from "./Systems/SporesExtraction.system";
import { TileInfoExtractionSystem } from "./Systems/TileInfoExtraction.system";
import { WaypointExtractionSystem } from "./Systems/WaypointExtraction.system";
import { WaypointInputSystem } from "./Systems/WaypointInput.system";
import { DEFAULT_CELL_SIZE, type MapConfig } from "./Types/Map.type";
import { ORBIT_INITIAL_ZOOM } from "./Utilities/OrbitCamera";

/**
 * Part cliente de la carte, toujours sans renderer : caméra, visée, survol
 * et extractions que lira le rendu. À appeler après l'état commun de la
 * carte.
 */
export function registerMapExtraction(
  runtime: GameRuntime,
  config: MapConfig = {},
): void {
  installMapExtractionResources(
    runtime.world,
    config.cellSize ?? DEFAULT_CELL_SIZE,
  );
  if (config.camera === "orbit") {
    runtime.world.resources.get(MapCameraResource).zoom = ORBIT_INITIAL_ZOOM;
    runtime
      .addResource(MapOrbitResource, { yaw: 0, glideTo: null, framed: false })
      .addSystem(new OrbitCameraInputSystem());
  } else {
    runtime.addSystem(new CameraInputSystem());
  }
  runtime
    .addSystem(new GridLayoutSystem())
    .addSystem(new HoverInputSystem())
    .addSystem(new WaypointInputSystem())
    .addSystem(new MapExtractionSystem())
    .addSystem(new SeedRangeExtractionSystem())
    .addSystem(new SporesExtractionSystem())
    .addSystem(new WaypointExtractionSystem())
    .addSystem(new TileInfoExtractionSystem())
    .addSystem(new DebugOverlayExtractionSystem());
}

export {
  installMapResources,
  installMapState,
} from "./Resources/installMapResources";
export { MapExtractionResource } from "./Resources/MapExtraction.resource";
export { SeedRangeExtractionResource } from "./Resources/SeedRangeExtraction.resource";
export { MapDebugOverlaysResource } from "./Resources/MapDebugOverlays.resource";
export { HoveredGridCellResource } from "./Resources/HoveredGridCell.resource";
export { TileInfoExtractionResource } from "./Resources/TileInfoExtraction.resource";
export { MapViewportResource } from "./Resources/MapViewport.resource";
export { MapCameraResource, MapOrbitResource };
export {
  MapPickingResource,
  type MapPicking,
} from "./Resources/MapPicking.resource";
export { screenToGrid } from "./Utilities/Viewport";
export type { MapConfig, MapViewConfig } from "./Types/Map.type";
export { applyCellChanges, restoreCells } from "./Storage/CellReplication";
export { applySporeChanges, restoreSpores } from "./Storage/SporeReplication";
export {
  SporesExtractionResource,
  SporesResource,
  type Spores,
} from "./Resources/Spores.resource";
export type { SporeChanges, SporeRecord } from "./Types/Spore.type";
export { applyWaypoints } from "./Storage/WaypointReplication";
export {
  WaypointExtractionResource,
  WaypointsResource,
  type Waypoints,
} from "./Resources/Waypoints.resource";
export type { WaypointReplica } from "./Types/Waypoint.type";
export {
  MapFacts,
  MapUiEvents,
  type MapFactMap,
  type MapIntentMap,
} from "./Resources/MapEvents.resource";
export {
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_WIDTH,
  type MapGridConfig,
} from "@/shared/content/map/mapGrid";
export { MAP_SYSTEMS } from "./SystemNames";
