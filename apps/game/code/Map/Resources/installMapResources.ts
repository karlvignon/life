import type { World } from "../../Core/ECS/World";
import {
  CellChangeLogResource,
  CellCommandGatewayResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import {
  queueDespawnLivingCell,
  queueSpawnLivingCell,
} from "../Storage/LivingCellStorage";
import { DEFAULT_CELL_SIZE } from "../Types/Map.type";
import { GridState } from "./Grid.resource";
import { HoveredGridCellResource } from "./HoveredGridCell.resource";
import {
  LifeIdSequence,
  LifeIdSequenceResource,
} from "./LifeIdSequence.resource";
import { MapCameraResource } from "./MapCamera.resource";
import { MapChangeBuffer } from "./MapChangeBuffer.resource";
import { MapFacts, MapUiEvents } from "./MapEvents.resource";
import { MapDebugOverlaysResource } from "./MapDebugOverlays.resource";
import {
  emptyMapExtraction,
  MapExtractionResource,
} from "./MapExtraction.resource";
import { MapRevision } from "./MapRevision.resource";
import { MapViewportResource } from "./MapViewport.resource";
import { SpatialIndex } from "./SpatialIndex.resource";
import { TileInfoExtractionResource } from "./TileInfoExtraction.resource";
import {
  createSimulationStep,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";

/** État de simulation de la carte : ce qu'un serveur fait tourner. */
export function installMapSimulationResources(
  world: World,
  width: number,
  height: number,
): void {
  world.resources.add(CellGridResource, new GridState(width, height));
  world.resources.add(CellSpatialResource, new SpatialIndex());
  world.resources.add(CellRevisionResource, new MapRevision());
  world.resources.add(CellChangeLogResource, new MapChangeBuffer());
  MapUiEvents.install(world);
  MapFacts.install(world);
  world.resources.add(LifeIdSequenceResource, new LifeIdSequence());
  if (!world.resources.has(SimulationStepResource)) {
    world.resources.add(SimulationStepResource, createSimulationStep());
  }
  world.resources.add(CellCommandGatewayResource, {
    spawn: queueSpawnLivingCell,
    despawn: queueDespawnLivingCell,
  });
}

/**
 * État propre à un client : caméra, repère écran, survol et extractions
 * destinées au rendu. Sans Pixi, mais sans objet côté serveur.
 */
export function installMapExtractionResources(
  world: World,
  cellSize = DEFAULT_CELL_SIZE,
): void {
  const grid = world.resources.get(CellGridResource);
  // La caméra démarre centrée sur la carte.
  world.resources.add(MapCameraResource, {
    centerX: grid.width / 2,
    centerY: grid.height / 2,
    zoom: 1,
  });
  world.resources.add(MapViewportResource, {
    cellSize,
    scale: 1,
    originX: 0,
    originY: 0,
  });
  world.resources.add(MapExtractionResource, emptyMapExtraction());
  world.resources.add(HoveredGridCellResource, { position: null });
  world.resources.add(TileInfoExtractionResource, {
    view: null,
    revision: 0,
    sourceKey: "",
  });
  world.resources.add(MapDebugOverlaysResource, {
    reproductibility: null,
    seedRange: null,
    revision: 0,
    sourceKey: "",
  });
}

/** Les deux à la fois, pour un test qui monte la carte sans le runtime. */
export function installMapResources(
  world: World,
  width: number,
  height: number,
  cellSize = DEFAULT_CELL_SIZE,
): void {
  installMapSimulationResources(world, width, height);
  installMapExtractionResources(world, cellSize);
}
