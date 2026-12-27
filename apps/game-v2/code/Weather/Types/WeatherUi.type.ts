import type { WeatherValues } from "@/shared/content/weather";
import type { ViewStore } from "../../Core/Utilities/ViewStore";

/** Ce que l'interface de la météo lit : celle du cycle courant. */
export interface WeatherUi {
  readonly weather: ViewStore<Readonly<WeatherValues>>;
}
