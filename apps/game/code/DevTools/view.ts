import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { DevUIRenderer } from "./Rendering/DevUI.renderer";
import { DevUiEvents } from "@/client/code/DevTools/Resources/DevUiEvents.resource";
import {
  DevUIMetrics,
  DevUIMetricsResource,
} from "@/client/code/DevTools/Resources/DevUIMetrics.resource";
import { DevUIPanelStateResource } from "@/client/code/DevTools/Resources/DevUIPanelState.resource";
import { DevUIViewResource } from "./Resources/DevUIView.resource";
import { DevUIViewDataResource } from "@/client/code/DevTools/Resources/DevUIViewData.resource";
import {
  DevUIExtractionSystem,
  extractDevUI,
} from "@/client/code/DevTools/Systems/DevUIExtraction.system";
import { DevUIInputSystem } from "@/client/code/DevTools/Systems/DevUIInput.system";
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
    // Ouvert au lancement ; un clic sur son en-tête le replie.
    .addResource(DevUIPanelStateResource, { open: true })
    .addResource(DevUIMetricsResource, metrics)
    .addResource(DevUIViewDataResource, extractDevUI(runtime.world, metrics))
    .addResource(DevUIViewResource, { layer, panel })
    .addSystem(new DevUIInputSystem())
    .addSystem(new DevUIExtractionSystem())
    .addSystem(new DevUIRenderSystem());
}
