import { Container, Rectangle } from "pixi.js";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import {
  UiLayersResource,
  type ScreenSize,
} from "@/client/code/Core/Runtime/ClientResources";
import { StageResource } from "./RenderResources";

/**
 * Crée une racine d'interface au-dessus de la scène. Un clic qui touche un
 * de ses enfants interactifs est signalé `overUi` dans les entrées.
 */
export function createUiLayer(runtime: GameRuntime, label: string): Container {
  const stage = runtime.world.resources.get(StageResource);
  const layers = runtime.world.resources.get(UiLayersResource);
  const layer = new Container();
  layer.label = label;
  stage.addChild(layer);
  layers.add(layer);
  runtime.addDisposable(() => {
    layers.delete(layer);
    stage.removeChild(layer);
    layer.destroy({ children: true });
  });
  return layer;
}

export function layoutUiLayer(layer: Container, screen: ScreenSize): void {
  layer.hitArea = new Rectangle(0, 0, screen.width, screen.height);
}
