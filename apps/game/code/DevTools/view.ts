import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { DevUIRenderer } from "./Rendering/DevUI.renderer";
import { DevUiEvents } from "./Resources/DevUiEvents.resource";
import {
  DevUIMetrics,
  DevUIMetricsResource,
} from "./Resources/DevUIMetrics.resource";
import { DevUIViewResource } from "./Resources/DevUIView.resource";
import { DevUIViewDataResource } from "./Resources/DevUIViewData.resource";
import {
  DevUIExtractionSystem,
  extractDevUI,
} from "./Systems/DevUIExtraction.system";
import { DevUIInputSystem } from "./Systems/DevUIInput.system";
import { DevUIRenderSystem } from "./Systems/DevUIRender.system";

/**
 * Panneau de debug : mesures de frame et réglages de simulation. À appeler
 * après la simulation : le panneau affiche l'état de Core, Cards et Weather.
 */
export function registerDevTools(runtime: GameRuntime): void {
  const layer = createUiLayer(runtime, "devUiLayer");
  layer.eventMode = "passive";
  const panel = new DevUIRenderer(DevUiEvents.install(runtime.world));
  layer.addChild(panel);
  const metrics = new DevUIMetrics();
  runtime
    .addResource(DevUIMetricsResource, metrics)
    .addResource(DevUIViewDataResource, extractDevUI(runtime.world, metrics))
    .addResource(DevUIViewResource, { layer, panel })
    .addSystem(new DevUIInputSystem())
    .addSystem(new DevUIExtractionSystem())
    .addSystem(new DevUIRenderSystem());
}
