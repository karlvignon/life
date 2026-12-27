import { DevSettingsResource } from "@/client/code/Core/Contracts/DevSettings.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { DeltaTimeResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { MapDebugOverlaysResource } from "@/client/code/Map/Resources/MapDebugOverlays.resource";
import { MapViewResource } from "../Resources/MapView.resource";

/**
 * Dessine les overlays de diagnostic : les scores de reproductibilité
 * extraits, et l'éclat des cases que `map.render` vient de réécrire.
 */
export class DebugOverlayRenderSystem implements System {
  readonly name = "map.debug-overlay-render";
  readonly phase = SystemPhase.Render;
  readonly after = ["map.render"] as const;
  readonly reads = [
    MapDebugOverlaysResource,
    DevSettingsResource,
    DeltaTimeResource,
  ] as const;
  readonly writes = [MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    const overlays = world.resources.get(MapDebugOverlaysResource);

    if (view.renderedOverlaysRevision !== overlays.revision) {
      view.renderedOverlaysRevision = overlays.revision;
      if (overlays.reproductibility) {
        view.scores.sync(overlays.reproductibility);
      } else {
        view.scores.clear();
      }
    }

    if (!world.resources.get(DevSettingsResource).chunkRenderDebugEnabled) {
      // Le réglage vient d'être coupé : les éclats en cours s'éteignent.
      for (const index of view.tileFlashes.clear()) {
        view.ground.setFlash(index, 0);
      }
      return;
    }
    const elapsedMs = world.resources.get(DeltaTimeResource).milliseconds;
    for (const { index, opacity } of view.tileFlashes.advance(elapsedMs)) {
      view.ground.setFlash(index, opacity);
    }
  }
}
