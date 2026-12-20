import { createUiLayer } from "../Core/Rendering/UiLayer";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { uiEvents } from "../Core/Runtime/RuntimeResources";
import { DevUIRenderer } from "./Rendering/DevUI.renderer";
import {
  DevUIState,
  DevUIStateResource,
} from "./Resources/DevUIState.resource";
import { DevUIViewResource } from "./Resources/DevUIView.resource";
import { DevUIInputSystem } from "./Systems/DevUIInput.system";
import { DevUIRenderSystem } from "./Systems/DevUIRender.system";
import type { DevUIEventMap } from "./Types/DevUI.type";

/** Panneau de debug : mesures de frame et réglages de simulation. */
export function registerDevTools(runtime: GameRuntime): void {
  const layer = createUiLayer(runtime, "devUiLayer");
  layer.eventMode = "passive";
  const panel = new DevUIRenderer(uiEvents<DevUIEventMap>(runtime.world));
  layer.addChild(panel);
  runtime
    .addResource(DevUIStateResource, new DevUIState())
    .addResource(DevUIViewResource, { layer, panel })
    .addSystem(new DevUIInputSystem())
    .addSystem(new DevUIRenderSystem());
}

export { DevUIInputSystem, DevUIRenderSystem, DevUIState, DevUIStateResource };
export type { DevOptions } from "./Types/DevUI.type";
