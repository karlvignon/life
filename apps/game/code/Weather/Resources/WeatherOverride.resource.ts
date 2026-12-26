import type { WeatherOverride } from "@/server/src/content/weather";
import { defineResource } from "../../Core/ECS/ComponentType";
import { defineFrameEvents } from "../../Core/Events/FrameEvents";

/**
 * Override de la météo : tant qu'il est actif, il masque la météo
 * saisonnière sans l'altérer. Le serveur l'applique ; ici, seule la
 * réplication l'écrit (`applyWeather`).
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

/** Demandes d'override, que `net.command-uplink` envoie au serveur. */
export const WeatherUiEvents =
  defineFrameEvents<WeatherIntentMap>("weather.ui-events");
