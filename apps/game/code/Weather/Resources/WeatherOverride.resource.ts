import type { WeatherOverride } from "@/shared/contracts/Weather";
import { defineResource } from "../../Core/ECS/ComponentType";
import { defineFrameEvents } from "../../Core/Events/FrameEvents";

/**
 * Override de la météo : tant qu'il est actif, il masque la météo
 * saisonnière sans l'altérer. Propriétaire et seul écrivain :
 * `weather.publish`, qui applique l'intention `weather:override`.
 */
export interface WeatherOverrideState {
  value: Readonly<WeatherOverride> | null;
}

export const WeatherOverrideResource =
  defineResource<WeatherOverrideState>("weather.override");

export type WeatherIntentMap = {
  /** `null` retire l'override ; `enabled: false` le garde en réserve. */
  "weather:override": { override: Readonly<WeatherOverride> | null };
};

/** Intentions adressées à Weather, lues par `weather.publish`. */
export const WeatherUiEvents =
  defineFrameEvents<WeatherIntentMap>("weather.ui-events");
