import type { WeatherSnapshot } from "@/shared/contracts/Weather";
import { defineResource } from "../ECS/ComponentType";

/**
 * Météo du cycle courant, lue par les règles de la simulation.
 * Propriétaire et seul écrivain : Weather (`weather.publish`).
 */
export const WeatherSnapshotResource = defineResource<WeatherSnapshot>(
  "core.weather-snapshot",
);
