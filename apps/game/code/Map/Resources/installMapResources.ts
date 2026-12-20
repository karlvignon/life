import type { World } from "../../Core/ECS/World";
import { CellCommandGatewayResource } from "../../Core/Contracts/Cell.contract";
import {
  queueDespawnLivingCell,
  queueSpawnLivingCell,
} from "../Storage/LivingCellStorage";
import { DEFAULT_CELL_SIZE } from "../Types/Map.type";
import { GridResource, GridState } from "./Grid.resource";
import { HoveredGridCellResource } from "./HoveredGridCell.resource";
import {
  LifeIdSequence,
  LifeIdSequenceResource,
} from "./LifeIdSequence.resource";
import { MapCameraResource } from "./MapCamera.resource";
import {
  MapChangeBuffer,
  MapChangeBufferResource,
} from "./MapChangeBuffer.resource";
import {
  MapCommandQueue,
  MapCommandQueueResource,
} from "./MapCommandQueue.resource";
import { MapCycleResource } from "./MapCycle.resource";
import { MapDebugOverlaysResource } from "./MapDebugOverlays.resource";
import {
  emptyMapExtraction,
  MapExtractionResource,
} from "./MapExtraction.resource";
import { MapRevision, MapRevisionResource } from "./MapRevision.resource";
import { MapViewportResource } from "./MapViewport.resource";
import { ModifierIndex, ModifierIndexResource } from "./ModifierIndex.resource";
import { SpatialIndex, SpatialIndexResource } from "./SpatialIndex.resource";
import { TileInfoExtractionResource } from "./TileInfoExtraction.resource";

export function installMapResources(
  world: World,
  width: number,
  height: number,
  cellSize = DEFAULT_CELL_SIZE,
): void {
  world.resources.add(GridResource, new GridState(width, height));
  world.resources.add(SpatialIndexResource, new SpatialIndex());
  world.resources.add(ModifierIndexResource, new ModifierIndex());
  world.resources.add(MapRevisionResource, new MapRevision());
  world.resources.add(MapChangeBufferResource, new MapChangeBuffer());
  world.resources.add(MapCommandQueueResource, new MapCommandQueue());
  world.resources.add(LifeIdSequenceResource, new LifeIdSequence());
  // La caméra démarre centrée sur la carte.
  world.resources.add(MapCameraResource, {
    centerX: width / 2,
    centerY: height / 2,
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
  if (!world.resources.has(MapCycleResource)) {
    world.resources.add(MapCycleResource, { current: 0 });
  }
  world.resources.add(CellCommandGatewayResource, {
    spawn: queueSpawnLivingCell,
    despawn: queueDespawnLivingCell,
  });
}
