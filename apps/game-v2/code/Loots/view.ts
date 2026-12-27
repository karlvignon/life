import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { MapViewportResource } from "@/client/code/Map/main";
import { StageResource } from "../Core/view";
import { PickupsRenderer } from "./Rendering/Pickups.renderer";
import { LootsViewResource } from "./Resources/LootsView.resource";
import { PickupsRenderSystem } from "./Systems/PickupsRender.system";

/** Les pickups posés sur la carte, dans la scène. */
export function registerLootsView(runtime: GameRuntime): void {
  const { resources } = runtime.world;
  const { scene } = resources.get(StageResource);
  const pickups = new PickupsRenderer(
    resources.get(MapViewportResource).display,
  );
  scene.add(pickups.object);
  runtime
    .addResource(LootsViewResource, { pickups, renderedPickupsRevision: -1 })
    .addSystem(new PickupsRenderSystem())
    .addDisposable(() => {
      scene.remove(pickups.object);
      pickups.destroy();
    });
}

export { LootsViewResource };
