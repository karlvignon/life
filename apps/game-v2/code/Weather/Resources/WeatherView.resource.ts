import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { WeatherUi } from "../Types/WeatherUi.type";

/** Ce que la vue de la météo publie pour l'interface. */
export interface WeatherView {
  readonly ui: WeatherUi;
}

export const WeatherViewResource = defineResource<WeatherView>("weather.view");
