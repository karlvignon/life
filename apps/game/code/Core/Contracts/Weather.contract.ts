import type { WeatherSnapshot } from "@/server/src/content/weather";
import { defineResource } from "../ECS/ComponentType";

/**
 * Météo du cycle courant, reçue du serveur.
 * Propriétaire : Weather ; écrite par la réplication (`applyWeather`).
 */
export const WeatherSnapshotResource = defineResource<WeatherSnapshot>(
  "core.weather-snapshot",
);
