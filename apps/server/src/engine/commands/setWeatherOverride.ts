import type { Command, CommandResult, MatchState } from "../types";
import { composeWeather } from "../weather/weather";

type SetWeatherOverrideCommand = Extract<
  Command,
  { type: "setWeatherOverride" }
>;

/**
 * Impose une météo à la place de celle de la saison, ou la rend à la saison
 * (`null`). La météo en vigueur change tout de suite : les règles du même pas
 * la lisent.
 */
export function setWeatherOverride(
  state: MatchState,
  cmd: SetWeatherOverrideCommand,
): CommandResult {
  if (!state.players.has(cmd.playerId)) {
    return { ok: false, code: "PLAYER_NOT_FOUND" };
  }

  state.weather.override = cmd.override && {
    enabled: cmd.override.enabled,
    windStrength: cmd.override.windStrength,
    degrees: cmd.override.degrees,
  };
  composeWeather(state.weather);
  return { ok: true };
}
