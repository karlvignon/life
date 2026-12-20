import type { SeasonName, WeatherValues } from "@/shared/contracts/Weather";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { WeatherConfig } from "../Utilities/WeatherMath";

/** Météo issue des saisons, mémorisée indépendamment de tout override. */
export interface SeasonalWeather extends WeatherValues {
  /** Cycle du dernier calcul ; -1 tant qu'aucun calcul n'a eu lieu. */
  cycle: number;
  season: SeasonName;
  windStrength: number;
  degrees: number;
}

export const WeatherConfigResource =
  defineResource<WeatherConfig>("weather.config");
export const SeasonalWeatherResource =
  defineResource<SeasonalWeather>("weather.seasonal");
