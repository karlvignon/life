import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import { DevSettingsResource } from "../../Core/Contracts/DevSettings.contract";
import { MapDebugOverlaysResource } from "../Resources/MapDebugOverlays.resource";
import { MapViewResource } from "../Resources/MapView.resource";

/** Dessine les overlays de diagnostic extraits et les flashs de chunks. */
export class DebugOverlayRenderSystem implements System {
  readonly name = "map.debug-overlay-render";
  readonly phase = SystemPhase.Render;
  readonly after = ["map.render"] as const;
  readonly reads = [
    MapDebugOverlaysResource,
    DevSettingsResource,
    DeltaTimeResource,
    CellGridResource,
  ] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const overlays = world.resources.get(MapDebugOverlaysResource);

    if (view.renderedOverlaysRevision !== overlays.revision) {
      view.renderedOverlaysRevision = overlays.revision;
      view.reproductibility.visible = overlays.reproductibility !== null;
      if (overlays.reproductibility) {
        view.reproductibility.sync(overlays.reproductibility);
      } else {
        view.reproductibility.clear();
      }
      view.seedRange.visible = overlays.seedRange !== null;
      if (overlays.seedRange) view.seedRange.sync(overlays.seedRange);
      else view.seedRange.clear();
    }

    const chunkDebug =
      world.resources.get(DevSettingsResource).chunkRenderDebugEnabled;
    if (!chunkDebug) {
      if (view.chunkDebug.visible) {
        view.chunkFlashes.clear();
        view.chunkDebug.clear();
        view.chunkDebug.visible = false;
      }
      return;
    }
    const grid = world.resources.get(CellGridResource);
    const hadMarkers = view.chunkFlashes.getMarkers().length > 0;
    view.chunkFlashes.update(
      world.resources.get(DeltaTimeResource).milliseconds,
    );
    view.chunkDebug.visible = true;
    if (hadMarkers) {
      view.chunkDebug.syncFromModel(view.chunkFlashes, grid.width, grid.height);
    }
  }
}
