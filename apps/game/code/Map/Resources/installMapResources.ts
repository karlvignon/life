import type { World } from "../../Core/ECS/World";
import { CellCommandGatewayResource } from "../../Core/Contracts/Cell.contract";
import {
  queueDespawnLivingCell,
  queueSpawnLivingCell,
} from "../Storage/LivingCellStorage";
import { GridResource, GridState } from "./Grid.resource";
import {
  LifeIdSequence,
  LifeIdSequenceResource,
} from "./LifeIdSequence.resource";
import {
  MapChangeBuffer,
  MapChangeBufferResource,
} from "./MapChangeBuffer.resource";
import {
  MapCommandQueue,
  MapCommandQueueResource,
} from "./MapCommandQueue.resource";
import { MapRevision, MapRevisionResource } from "./MapRevision.resource";
import {
  emptyMapExtraction,
  MapExtractionResource,
} from "./MapExtraction.resource";
import { HoveredGridCellResource } from "./HoveredGridCell.resource";
import { TileInfoExtractionResource } from "./TileInfoExtraction.resource";
import { MapCycleResource } from "./MapCycle.resource";
import { ModifierIndex, ModifierIndexResource } from "./ModifierIndex.resource";
import { SpatialIndex, SpatialIndexResource } from "./SpatialIndex.resource";

export function installMapResources(
  world: World,
  width: number,
  height: number,
): void {
  world.resources.add(GridResource, new GridState(width, height));
  world.resources.add(SpatialIndexResource, new SpatialIndex());
  world.resources.add(ModifierIndexResource, new ModifierIndex());
  world.resources.add(MapRevisionResource, new MapRevision());
  world.resources.add(MapChangeBufferResource, new MapChangeBuffer());
  world.resources.add(MapCommandQueueResource, new MapCommandQueue());
  world.resources.add(LifeIdSequenceResource, new LifeIdSequence());
  world.resources.add(MapExtractionResource, emptyMapExtraction(width, height));
  world.resources.add(HoveredGridCellResource, { position: null });
  world.resources.add(TileInfoExtractionResource, { snapshot: null });
  world.resources.add(MapCycleResource, { current: 0 });
  world.resources.add(CellCommandGatewayResource, {
    spawn: queueSpawnLivingCell,
    despawn: queueDespawnLivingCell,
  });
}
