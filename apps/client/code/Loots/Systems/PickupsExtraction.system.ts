import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  PickupsExtractionResource,
  PickupsResource,
} from "../Resources/Pickups.resource";

/** Extrait les pickups à dessiner : leur case et leur type. */
export class PickupsExtractionSystem implements System {
  readonly name = "loots.pickups-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [PickupsResource] as const;
  readonly writes = [PickupsExtractionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const store = world.resources.get(PickupsResource);
    const extraction = world.resources.get(PickupsExtractionResource);
    if (store.revision === extraction.revision) return;
    extraction.snapshot = { pickups: [...store.byIndex.values()] };
    extraction.revision = store.revision;
  }
}
