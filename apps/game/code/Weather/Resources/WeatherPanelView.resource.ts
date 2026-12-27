import type { Container } from "pixi.js";
import type { WeatherSnapshot } from "@/shared/content/weather";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { WeatherPanelRenderer } from "../Rendering/WeatherPanel.renderer";

export interface WeatherPanelView {
  readonly layer: Container;
  readonly panel: WeatherPanelRenderer;
  renderedSnapshot: Readonly<WeatherSnapshot> | null;
  renderedScreenRevision: number;
}

export const WeatherPanelViewResource =
  defineResource<WeatherPanelView>("weather.panel-view");
