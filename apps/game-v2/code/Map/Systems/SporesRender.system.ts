import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { SporesExtractionResource } from "@/client/code/Map/Resources/Spores.resource";
import { MapViewResource } from "../Resources/MapView.resource";

/** Dessine les spores extraits ; ne lit aucun spore du monde. */
export class SporesRenderSystem implements System {
  readonly name = "map.spores-render";
  readonly phase = SystemPhase.Render;
  readonly after = ["map.render"] as const;
  readonly reads = [SporesExtractionResource] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const extraction = world.resources.get(SporesExtractionResource);
    if (view.renderedSporesRevision === extraction.revision) return;
    view.renderedSporesRevision = extraction.revision;
    view.spores.sync(extraction.snapshot);
  }
}
