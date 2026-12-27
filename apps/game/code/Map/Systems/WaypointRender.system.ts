import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { MapViewResource } from "../Resources/MapView.resource";
import { WaypointExtractionResource } from "@/client/code/Map/Resources/Waypoints.resource";

/** Dessine le waypoint extrait ; ne lit aucun waypoint du monde. */
export class WaypointRenderSystem implements System {
  readonly name = "map.waypoint-render";
  readonly phase = SystemPhase.Render;
  readonly after = ["map.render"] as const;
  readonly reads = [WaypointExtractionResource] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const extraction = world.resources.get(WaypointExtractionResource);
    if (view.renderedWaypointRevision === extraction.revision) return;
    view.renderedWaypointRevision = extraction.revision;
    view.waypoint.sync(extraction.marker);
  }
}
