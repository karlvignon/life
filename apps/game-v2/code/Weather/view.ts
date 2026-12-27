import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import type { WeatherValues } from "@/shared/content/weather";
import { ViewStore } from "../Core/Utilities/ViewStore";
import { WeatherViewResource } from "./Resources/WeatherView.resource";
import { WeatherPanelRenderSystem } from "./Systems/WeatherPanelRender.system";
import type { WeatherUi } from "./Types/WeatherUi.type";

/** Panneau de la météo. Rend ce que l'interface lit ; `WeatherPanel` le dessine. */
export function registerWeatherView(runtime: GameRuntime): WeatherUi {
  const ui: WeatherUi = {
    weather: new ViewStore<Readonly<WeatherValues>>(
      runtime.world.resources.get(WeatherSnapshotResource),
    ),
  };
  runtime
    .addResource(WeatherViewResource, { ui })
    .addSystem(new WeatherPanelRenderSystem());
  return ui;
}

export { WeatherPanel } from "./components/weather-panel";
export type { WeatherUi } from "./Types/WeatherUi.type";
