import { WeatherSnapshotResource } from "../Core/Contracts/Weather.contract";
import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  SeasonalWeatherResource,
  WeatherConfigResource,
} from "./Resources/Weather.resource";
import {
  WeatherOverrideResource,
  WeatherUiEvents,
} from "./Resources/WeatherOverride.resource";
import { SeasonalWeatherSystem } from "./Systems/SeasonalWeather.system";
import { WeatherPublishSystem } from "./Systems/WeatherPublish.system";
import {
  computeSeasonalWeather,
  DEFAULT_WEATHER_CONFIG,
  type WeatherConfig,
} from "./Utilities/WeatherMath";

export interface WeatherFeatureConfig {
  readonly variation?: WeatherConfig;
}

/**
 * Ressources et systèmes de simulation. Requiert la feature Season,
 * enregistrée avant : la météo initiale se calcule sur sa transition.
 */
export function registerWeatherFeature(
  runtime: GameRuntime,
  config: WeatherFeatureConfig = {},
): void {
  const variation = config.variation ?? DEFAULT_WEATHER_CONFIG;
  const season = runtime.world.resources.tryGet(SeasonStateResource);
  if (!season) {
    throw new Error(
      "registerWeatherFeature requires the Season feature: call registerSeasonFeature first",
    );
  }
  const { transition } = season;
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
    .addResource(WeatherOverrideResource, { value: null })
    .addSystem(new SeasonalWeatherSystem())
    .addSystem(new WeatherPublishSystem());
  WeatherUiEvents.install(runtime.world);
}

export { computeSeasonalWeather };
export type { WeatherConfig };
export type { WeatherPanelConfig } from "./Types/WeatherPanel.type";
export {
  WeatherOverrideResource,
  WeatherUiEvents,
} from "./Resources/WeatherOverride.resource";
export type { WeatherIntentMap } from "./Resources/WeatherOverride.resource";
export { WEATHER_SYSTEMS } from "./SystemNames";
