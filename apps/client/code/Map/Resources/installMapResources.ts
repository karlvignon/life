import {
  CellChangeLogResource,
  CellCommandGatewayResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import {
  createSimulationStep,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import { createMapDisplay } from "../../Core/Display/createMapDisplay";
import type { World } from "../../Core/ECS/World";
import type { GridKind } from "@/shared/content/map/grid";
import { GridState } from "./Grid.resource";
import { MapChangeBuffer } from "./MapChangeBuffer.resource";
import { MapFacts, MapUiEvents } from "./MapEvents.resource";
import { MapRevision } from "./MapRevision.resource";
import { SpatialIndex } from "./SpatialIndex.resource";
import {
  emptySpores,
  emptySporesExtraction,
  SporesExtractionResource,
  SporesResource,
} from "./Spores.resource";
import {
  queueDespawnLivingCell,
  queueRestoreLivingCell,
} from "../Storage/LivingCellStorage";
import { DEFAULT_CELL_SIZE } from "../Types/Map.type";
import { HoveredGridCellResource } from "./HoveredGridCell.resource";
import { MapCameraResource } from "./MapCamera.resource";
import { flatPicking, MapPickingResource } from "./MapPicking.resource";
import { MapDebugOverlaysResource } from "./MapDebugOverlays.resource";
import {
  emptyMapExtraction,
  MapExtractionResource,
} from "./MapExtraction.resource";
import { MapViewportResource } from "./MapViewport.resource";
import {
  emptySeedRangeExtraction,
  SeedRangeExtractionResource,
} from "./SeedRangeExtraction.resource";
import { TileInfoExtractionResource } from "./TileInfoExtraction.resource";
import {
  emptyWaypointExtraction,
  emptyWaypoints,
  WaypointExtractionResource,
  WaypointsResource,
} from "./Waypoints.resource";

/**
 * La carte reçue du serveur : grille, index spatial, révision, journal des
 * changements, spores, waypoints et passerelle d'apparition d'une cellule. Le client y refait
 * ce que le serveur lui envoie. Ne dépend ni de l'affichage ni d'un pointeur.
 */
export function installMapState(
  world: World,
  width: number,
  height: number,
  /** Forme des cases de la partie ; carrées quand elle est absente. */
  kind?: GridKind,
): void {
  world.resources.add(CellGridResource, new GridState(width, height, kind));
  world.resources.add(CellSpatialResource, new SpatialIndex());
  world.resources.add(CellRevisionResource, new MapRevision());
  world.resources.add(CellChangeLogResource, new MapChangeBuffer());
  world.resources.add(SporesResource, emptySpores());
  world.resources.add(WaypointsResource, emptyWaypoints());
  MapUiEvents.install(world);
  MapFacts.install(world);
  if (!world.resources.has(SimulationStepResource)) {
    world.resources.add(SimulationStepResource, createSimulationStep());
  }
  world.resources.add(CellCommandGatewayResource, {
    restore: queueRestoreLivingCell,
    despawn: queueDespawnLivingCell,
  });
}

/**
 * Ressources de la part cliente : caméra, viewport, survol et extractions
 * que lit le rendu. Requiert l'état commun de la carte (`installMapState`).
 */
export function installMapExtractionResources(
  world: World,
  cellSize = DEFAULT_CELL_SIZE,
): void {
  const grid = world.resources.get(CellGridResource);
  // L'affichage suit la forme des cases de la grille de la partie.
  const display = createMapDisplay(grid.geometry.kind, cellSize);
  // La caméra démarre centrée sur la carte.
  const extent = display.mapSize(grid);
  world.resources.add(MapCameraResource, {
    centerX: extent.width / 2 / display.pitch.x,
    centerY: extent.height / 2 / display.pitch.y,
    zoom: 1,
  });
  world.resources.add(MapViewportResource, {
    cellSize,
    display,
    scale: 1,
    originX: 0,
    originY: 0,
  });
  world.resources.add(MapPickingResource, flatPicking(world));
  world.resources.add(MapExtractionResource, emptyMapExtraction());
  world.resources.add(SporesExtractionResource, emptySporesExtraction());
  world.resources.add(SeedRangeExtractionResource, emptySeedRangeExtraction());
  world.resources.add(WaypointExtractionResource, emptyWaypointExtraction());
  world.resources.add(HoveredGridCellResource, { position: null });
  world.resources.add(TileInfoExtractionResource, {
    view: null,
    revision: 0,
    sourceKey: "",
  });
  world.resources.add(MapDebugOverlaysResource, {
    reproductibility: null,
    revision: 0,
    sourceKey: "",
  });
}

/** Carte complète d'une réplique : l'état commun et la part cliente. */
export function installMapResources(
  world: World,
  width: number,
  height: number,
  cellSize = DEFAULT_CELL_SIZE,
  kind?: GridKind,
): void {
  installMapState(world, width, height, kind);
  installMapExtractionResources(world, cellSize);
}
