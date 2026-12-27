import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { layoutUiLayer } from "../../Core/view";
import { ScreenSizeResource } from "@/client/code/Core/Runtime/ClientResources";
import { MapViewResource } from "../Resources/MapView.resource";
import { TileInfoExtractionResource } from "@/client/code/Map/Resources/TileInfoExtraction.resource";

export class TileInfoRenderSystem implements System {
  readonly name = "map.tile-info-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [TileInfoExtractionResource, ScreenSizeResource] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const screen = world.resources.get(ScreenSizeResource);
    const extraction = world.resources.get(TileInfoExtractionResource);

    if (view.renderedScreenRevision !== screen.revision) {
      layoutUiLayer(view.tileInfoLayer, screen);
      view.tileInfo.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }
    if (view.renderedTileInfoRevision !== extraction.revision) {
      view.tileInfo.setView(extraction.view);
      view.renderedTileInfoRevision = extraction.revision;
    }
  }
}
