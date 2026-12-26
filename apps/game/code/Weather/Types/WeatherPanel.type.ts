export type HorizontalAlign = "start" | "center" | "end";
export type VerticalAlign = "start" | "center" | "end";

export interface WeatherPanelLayoutConfig {
  anchor: { x: number; y: number };
  horizontalAlign: HorizontalAlign;
  verticalAlign: VerticalAlign;
  margin?: { x: number; y: number };
}

export const DEFAULT_WEATHER_PANEL_LAYOUT: WeatherPanelLayoutConfig = {
  anchor: { x: 0, y: 1 },
  horizontalAlign: "start",
  verticalAlign: "end",
  margin: { x: 12, y: 12 },
};

export interface WeatherPanelConfig {
  readonly layout?: WeatherPanelLayoutConfig;
}
