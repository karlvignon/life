import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import { WeatherSnapshotResource } from "../Core/Contracts/Weather.contract";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  WeatherOverrideResource,
  WeatherUiEvents,
} from "./Resources/WeatherOverride.resource";

/**
 * Météo reçue du serveur : celle du cycle courant, l'override en vigueur et
 * les intentions qui le demandent. Requiert la feature Season, enregistrée
 * avant.
 *
 * La météo posée ici est neutre : la première trame la remplace.
 */
export function installWeatherState(runtime: GameRuntime): void {
  const season = runtime.world.resources.tryGet(SeasonStateResource);
  if (!season) {
    throw new Error(
      "installWeatherState requires the Season feature: call registerSeasonFeature first",
    );
  }
  const { transition } = season;
  runtime
    .addResource(
      WeatherSnapshotResource,
      Object.freeze({
        cycle: transition.currentCycle,
        season: transition.currentSeason.name,
        windStrength: 0,
        degrees: 0,
      }),
    )
    .addResource(WeatherOverrideResource, { value: null });
  WeatherUiEvents.install(runtime.world);
}

export {
  WeatherOverrideResource,
  WeatherUiEvents,
} from "./Resources/WeatherOverride.resource";
export type { WeatherIntentMap } from "./Resources/WeatherOverride.resource";
export {
  applyWeather,
  type WeatherReplica,
} from "./Utilities/WeatherReplication";
export type { WeatherPanelConfig } from "./Types/WeatherPanel.type";
