import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { EssenceCatalogResource } from "../../Plants/Resources/EssenceCatalog.resource";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { VitalityComponentType } from "../Components/Vitality.component";
import { GridResource } from "../Resources/Grid.resource";
import { HoveredGridCellResource } from "../Resources/HoveredGridCell.resource";
import { MapCycleResource } from "../Resources/MapCycle.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { ModifierIndexResource } from "../Resources/ModifierIndex.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { TileInfoExtractionResource } from "../Resources/TileInfoExtraction.resource";
import { packIndex } from "../Types/Grid.type";
import type { TileInfoView } from "../Types/TileInfo.type";

/** Assemble les données d'infobulle de la case survolée. */
export class TileInfoExtractionSystem implements System {
  readonly name = "map.tile-info-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    HoveredGridCellResource,
    GridResource,
    SpatialIndexResource,
    ModifierIndexResource,
    EssenceCatalogResource,
    MapRevisionResource,
    MapCycleResource,
  ] as const;
  readonly writes = [TileInfoExtractionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const target = world.resources.get(HoveredGridCellResource).position;
    const output = world.resources.get(TileInfoExtractionResource);
    const grid = world.resources.get(GridResource);
    const visible = target !== null && grid.contains(target.x, target.y);
    // Les modificateurs expirent avec le cycle sans toucher la révision Map.
    const sourceKey = visible
      ? [
          target.x,
          target.y,
          world.resources.get(MapRevisionResource).current,
          world.resources.get(MapCycleResource).current,
        ].join(":")
      : "";
    if (sourceKey === output.sourceKey) return;

    output.sourceKey = sourceKey;
    output.view = visible ? extractTileInfo(world, target.x, target.y) : null;
    output.revision++;
  }
}

function extractTileInfo(world: World, x: number, y: number): TileInfoView {
  const grid = world.resources.get(GridResource);
  const essences = world.resources.get(EssenceCatalogResource);
  const index = packIndex(x, y, grid.width);
  const entity = world.resources.get(SpatialIndexResource).getByIndex(index);

  let cell: TileInfoView["cell"] = null;
  if (entity !== undefined) {
    const essence = essences.get(
      world.requireComponent(entity, EssenceRefComponentType).essenceId,
    );
    const vitality = world.requireComponent(entity, VitalityComponentType);
    cell = Object.freeze({
      essenceName: essence.name,
      essenceColor: essence.color,
      life: vitality.life,
      maximumLife: vitality.maximumLife,
      playerId: world.requireComponent(entity, OwnershipComponentType).playerId,
    });
  }

  const modifiers = world.resources
    .get(ModifierIndexResource)
    .getAt(x, y)
    .map((modifier) =>
      Object.freeze({
        property: modifier.property,
        mode: modifier.mode,
        value: modifier.value,
        sourceName: essences.has(modifier.sourceEssenceId)
          ? essences.get(modifier.sourceEssenceId).name
          : modifier.sourceEssenceId,
        sourceX: modifier.sourceX,
        sourceY: modifier.sourceY,
      }),
    );

  return Object.freeze({ x, y, cell, modifiers: Object.freeze(modifiers) });
}
