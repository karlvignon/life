import type { Container } from "pixi.js";
import { StageResource } from "./Rendering/RenderResources";
import type { GameRuntime } from "./Runtime/GameRuntime";

/**
 * Point d'entrée de l'affichage : donne la scène PixiJS aux vues des
 * features. À appeler après `registerCoreFeature`, avant toute vue.
 */
export function registerCoreView(runtime: GameRuntime, stage: Container): void {
  runtime.addResource(StageResource, stage);
}

export { StageResource };
export { createUiLayer, layoutUiLayer } from "./Rendering/UiLayer";
