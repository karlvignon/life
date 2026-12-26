import type { MatchState } from "../types";
import { composeWeather, refreshSeasonalWeather } from "../weather/weather";

/**
 * Calcule la météo saisonnière une fois par cycle, puis compose celle qui
 * s'applique : un override actif la masque sans l'altérer.
 */
export function weatherSystem(state: MatchState): void {
  refreshSeasonalWeather(
    state.weather,
    state.season.transition,
    state.rules.weather,
  );
  composeWeather(state.weather);
}
