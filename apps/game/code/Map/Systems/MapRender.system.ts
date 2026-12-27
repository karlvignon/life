import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { DevSettingsResource } from "@/client/code/Core/Contracts/DevSettings.contract";
import { MapExtractionResource } from "@/client/code/Map/Resources/MapExtraction.resource";
import { MapViewResource } from "../Resources/MapView.resource";
import { MapViewportResource } from "@/client/code/Map/Resources/MapViewport.resource";

/** Applique la mise à jour visuelle extraite ; ne lit aucune cellule. */
export class MapRenderSystem implements System {
  readonly name = "map.render";
  readonly phase = SystemPhase.Render;
  readonly reads = [MapViewportResource, DevSettingsResource] as const;
  readonly writes = [MapExtractionResource, MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const viewport = world.resources.get(MapViewportResource);
    const extraction = world.resources.get(MapExtractionResource);

    if (view.grid.x !== viewport.originX || view.grid.y !== viewport.originY) {
      view.grid.position.set(viewport.originX, viewport.originY);
    }
    if (view.grid.scale.x !== viewport.scale) {
      view.grid.scale.set(viewport.scale);
    }

    const update = extraction.pendingUpdate;
    if (!update) return;
    extraction.pendingUpdate = null;
    const renderedChunks = view.grid.applyUpdate(update);
    if (world.resources.get(DevSettingsResource).chunkRenderDebugEnabled) {
      view.chunkFlashes.flash(renderedChunks);
    }
  }
}
