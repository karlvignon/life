import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { WeatherPanelRenderer } from "./Rendering/WeatherPanel.renderer";
import { WeatherPanelViewResource } from "./Resources/WeatherPanelView.resource";
import { WeatherPanelRenderSystem } from "./Systems/WeatherPanelRender.system";
import type { WeatherPanelConfig } from "@/client/code/Weather/Types/WeatherPanel.type";

/** Panneau météo PixiJS, optionnel pour une exécution sans affichage. */
export function registerWeatherPanel(
  runtime: GameRuntime,
  config: WeatherPanelConfig = {},
): void {
  const layer = createUiLayer(runtime, "weatherPanelLayer");
  const panel = new WeatherPanelRenderer(config.layout);
  layer.addChild(panel);
  runtime
    .addResource(WeatherPanelViewResource, {
      layer,
      panel,
      renderedSnapshot: null,
      renderedScreenRevision: -1,
    })
    .addSystem(new WeatherPanelRenderSystem());
}
