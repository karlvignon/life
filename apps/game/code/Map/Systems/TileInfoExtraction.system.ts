import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { GridResource } from "../Resources/Grid.resource";
import { HoveredGridCellResource } from "../Resources/HoveredGridCell.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { TileInfoExtractionResource } from "../Resources/TileInfoExtraction.resource";
import { extractLivingCellSnapshot } from "../Storage/LivingCellStorage";

export class TileInfoExtractionSystem implements System {
  readonly name = "map.tile-info-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly after = ["map.render-extraction"] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const target = world.resources.get(HoveredGridCellResource).position;
    const output = world.resources.get(TileInfoExtractionResource);
    if (!target) {
      output.snapshot = null;
      return;
    }
    const grid = world.resources.get(GridResource);
    const entity = grid.contains(target.x, target.y)
      ? world.resources
          .get(SpatialIndexResource)
          .getAt(target.x, target.y, grid.width)
      : undefined;
    output.snapshot =
      entity === undefined ? null : extractLivingCellSnapshot(world, entity);
  }
}
