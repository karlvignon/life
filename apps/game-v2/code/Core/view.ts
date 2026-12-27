import { UiLayersResource } from "@/client/code/Core/Runtime/ClientResources";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import type { HitTarget } from "@/client/code/Core/Runtime/Platform";
import { type Stage, StageResource } from "./Rendering/RenderResources";

/**
 * Point d'entrée de l'affichage : donne la scène Three.js aux vues des
 * features, et déclare l'interface HTML comme racine d'interface, pour qu'un
 * clic sur un panneau n'atteigne pas la carte. À appeler après
 * `registerCoreClient`, avant toute vue.
 */
export function registerCoreView(
  runtime: GameRuntime,
  stage: Stage,
  ui: HitTarget,
): void {
  runtime.addResource(StageResource, stage);
  const layers = runtime.world.resources.get(UiLayersResource);
  layers.add(ui);
  runtime.addDisposable(() => layers.delete(ui));
}

export { type Stage, StageResource };
export { ThreeStage } from "./Rendering/ThreeStage";
