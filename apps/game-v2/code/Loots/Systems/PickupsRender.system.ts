import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { DeltaTimeResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { PickupsExtractionResource } from "@/client/code/Loots/main";
import { LootsViewResource } from "../Resources/LootsView.resource";

/** Dessine les pickups extraits et les fait flotter, à chaque frame. */
export class PickupsRenderSystem implements System {
  readonly name = "loots.pickups-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [PickupsExtractionResource, DeltaTimeResource] as const;
  readonly writes = [LootsViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(LootsViewResource);
    const extraction = world.resources.get(PickupsExtractionResource);
    if (view.renderedPickupsRevision !== extraction.revision) {
      view.renderedPickupsRevision = extraction.revision;
      view.pickups.sync(extraction.snapshot);
    }
    view.pickups.advance(world.resources.get(DeltaTimeResource).milliseconds);
  }
}
