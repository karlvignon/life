import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { SeedRangeExtractionResource } from "@/client/code/Map/Resources/SeedRangeExtraction.resource";
import { MapViewResource } from "../Resources/MapView.resource";

/** Éclaire les dalles de la portée de semis extraite. */
export class SeedRangeRenderSystem implements System {
  readonly name = "map.seed-range-render";
  readonly phase = SystemPhase.Render;
  readonly after = ["map.render"] as const;
  readonly reads = [SeedRangeExtractionResource] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const extraction = world.resources.get(SeedRangeExtractionResource);
    if (view.renderedSeedRangeRevision === extraction.revision) return;
    view.renderedSeedRangeRevision = extraction.revision;
    view.ground.setSeedRange(extraction.snapshot);
  }
}
