import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { TileInfoExtractionResource } from "@/client/code/Map/Resources/TileInfoExtraction.resource";
import { MapViewResource } from "../Resources/MapView.resource";

/**
 * Publie les infos extraites de la case survolée. L'extraction ne remplace
 * sa vue que si elle change : la publier telle quelle suffit.
 */
export class TileInfoRenderSystem implements System {
  readonly name = "map.tile-info-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [TileInfoExtractionResource] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    world.resources
      .get(MapViewResource)
      .ui.tileInfo.set(world.resources.get(TileInfoExtractionResource).view);
  }
}
