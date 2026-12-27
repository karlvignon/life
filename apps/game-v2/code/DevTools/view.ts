import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { DevUiEvents } from "@/client/code/DevTools/Resources/DevUiEvents.resource";
import {
  DevUIMetrics,
  DevUIMetricsResource,
} from "@/client/code/DevTools/Resources/DevUIMetrics.resource";
import {
  createDevUIPanelState,
  DevUIPanelStateResource,
} from "@/client/code/DevTools/Resources/DevUIPanelState.resource";
import { DevUIViewDataResource } from "@/client/code/DevTools/Resources/DevUIViewData.resource";
import {
  DevUIExtractionSystem,
  extractDevUI,
} from "@/client/code/DevTools/Systems/DevUIExtraction.system";
import { DevUIInputSystem } from "@/client/code/DevTools/Systems/DevUIInput.system";
import type {
  DevUISliderView,
  DevUIViewData,
} from "@/client/code/DevTools/Utilities/DevUIViewData";
import { ViewStore } from "../Core/Utilities/ViewStore";
import { DevToolsViewResource } from "./Resources/DevToolsView.resource";
import { DevToolsPanelRenderSystem } from "./Systems/DevToolsPanelRender.system";
import type { DevStatsViewModel, DevToolsUi } from "./Types/DevToolsUi.type";

/**
 * Panneau de debug : mesures de frame et réglages de simulation. À appeler
 * après les autres vues : le panneau affiche l'état de Core, Cards et
 * Weather. Rend ce que l'interface lit ; `DevToolsPanel` le dessine.
 */
export function registerDevToolsView(runtime: GameRuntime): DevToolsUi {
  const events = DevUiEvents.install(runtime.world);
  const metrics = new DevUIMetrics();
  runtime
    .addResource(DevUIPanelStateResource, createDevUIPanelState())
    .addResource(DevUIMetricsResource, metrics);
  const initial = extractDevUI(runtime.world, metrics);
  const ui: DevToolsUi = {
    stats: new ViewStore<DevStatsViewModel>(
      { fps: initial.fps, averageRenderTimeMs: initial.averageRenderTimeMs },
      isSameStats,
    ),
    settings: new ViewStore<DevUIViewData>(initial, isSameSettings),
    events,
  };
  runtime
    .addResource(DevUIViewDataResource, initial)
    .addResource(DevToolsViewResource, { ui })
    .addSystem(new DevUIInputSystem())
    .addSystem(new DevUIExtractionSystem())
    .addSystem(new DevToolsPanelRenderSystem());
  return ui;
}

/** Le temps de rendu s'écrit au centième de milliseconde. */
function isSameStats(
  previous: DevStatsViewModel,
  next: DevStatsViewModel,
): boolean {
  return (
    previous.fps === next.fps &&
    previous.averageRenderTimeMs.toFixed(2) ===
      next.averageRenderTimeMs.toFixed(2)
  );
}

/** Tout ce que le panneau montre, hors mesures de frame. */
function isSameSettings(previous: DevUIViewData, next: DevUIViewData): boolean {
  return (
    previous.open === next.open &&
    previous.behaviorsOpen === next.behaviorsOpen &&
    // `behaviors` vient du catalogue, qui ne change pas en cours de partie.
    previous.behaviorCapacity === next.behaviorCapacity &&
    isSameSlider(previous.speed, next.speed) &&
    previous.weatherOverrideEnabled === next.weatherOverrideEnabled &&
    isSameSlider(previous.windStrength, next.windStrength) &&
    isSameSlider(previous.degrees, next.degrees) &&
    previous.cardStaminaCostsDisabled === next.cardStaminaCostsDisabled &&
    previous.reproductibilityMapEnabled === next.reproductibilityMapEnabled &&
    previous.teamColorsEnabled === next.teamColorsEnabled
  );
}

function isSameSlider(
  previous: DevUISliderView,
  next: DevUISliderView,
): boolean {
  return (
    previous.value === next.value && previous.normalized === next.normalized
  );
}

export { DevBehaviorsPanel } from "./components/dev-behaviors-panel";
export { DevToolsPanel } from "./components/dev-tools-panel";
export type { DevToolsUi } from "./Types/DevToolsUi.type";
