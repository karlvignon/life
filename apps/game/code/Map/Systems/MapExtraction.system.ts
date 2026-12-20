import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { GridResource } from "../Resources/Grid.resource";
import { MapExtractionResource } from "../Resources/MapExtraction.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { extractLivingCellSnapshot } from "../Storage/LivingCellStorage";

/** Produit un frame immutable ; aucun objet ECS mutable ne fuit vers Rendering. */
export class MapExtractionSystem implements System {
  readonly name = "map.render-extraction";
  readonly phase = SystemPhase.RenderExtraction;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const grid = world.resources.get(GridResource);
    const livingCells = [...world.query(LivingCellComponentType)]
      .map(([entity]) => extractLivingCellSnapshot(world, entity))
      .sort((left, right) => left.y - right.y || left.x - right.x);
    world.resources.get(MapExtractionResource).frame = Object.freeze({
      revision: world.resources.get(MapRevisionResource).current,
      gridWidth: grid.width,
      gridHeight: grid.height,
      livingCells: Object.freeze(livingCells),
    });
  }
}
