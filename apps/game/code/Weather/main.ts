import { WeatherSnapshotResource } from "../Core/Contracts/Cell.contract";
import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import { createUiLayer } from "../Core/Rendering/UiLayer";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { WeatherPanelRenderer } from "./Rendering/WeatherPanel.renderer";
import {
  SeasonalWeatherResource,
  WeatherConfigResource,
} from "./Resources/Weather.resource";
import { WeatherPanelViewResource } from "./Resources/WeatherPanelView.resource";
import { SeasonalWeatherSystem } from "./Systems/SeasonalWeather.system";
import { WeatherPanelRenderSystem } from "./Systems/WeatherPanelRender.system";
import { WeatherPublishSystem } from "./Systems/WeatherPublish.system";
import type { WeatherPanelLayoutConfig } from "./Types/WeatherPanel.type";
import {
  computeSeasonalWeather,
  DEFAULT_WEATHER_CONFIG,
  type WeatherConfig,
} from "./Utilities/WeatherMath";

export interface WeatherFeatureConfig {
  readonly variation?: WeatherConfig;
}

export interface WeatherPanelConfig {
  readonly layout?: WeatherPanelLayoutConfig;
}

/** Ressources et systèmes de simulation ; requiert la feature Season. */
export function registerWeatherFeature(
  runtime: GameRuntime,
  config: WeatherFeatureConfig = {},
): void {
  const variation = config.variation ?? DEFAULT_WEATHER_CONFIG;
  const { transition } = runtime.world.resources.get(SeasonStateResource);
  const initial = computeSeasonalWeather(transition, variation);
  const seasonal = {
    cycle: transition.currentCycle,
    season: transition.currentSeason.name,
    ...initial,
  };
  runtime
    .addResource(WeatherConfigResource, variation)
    .addResource(SeasonalWeatherResource, seasonal)
    .addResource(WeatherSnapshotResource, Object.freeze({ ...seasonal }))
    .addSystem(new SeasonalWeatherSystem())
    .addSystem(new WeatherPublishSystem());
}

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

export { SeasonalWeatherSystem, WeatherPublishSystem };
export { SeasonalWeatherResource, WeatherConfigResource };
export { computeSeasonalWeather, DEFAULT_WEATHER_CONFIG };
export type { WeatherConfig, WeatherPanelLayoutConfig };
