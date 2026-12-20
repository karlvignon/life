/** Contrats météo stables partagés entre les features. */
export type WeatherRange = readonly [min: number, max: number];

export type SeasonName = "Spring" | "Summer" | "Autumn" | "Winter";

export interface SeasonWeatherSnapshot {
  name: SeasonName;
  windStrenghRange: WeatherRange;
  degreeRange: WeatherRange;
}

export interface WeatherTransition {
  currentCycle: number;
  currentSeason: SeasonWeatherSnapshot;
  nextSeason: SeasonWeatherSnapshot;
  progress: number;
}

export interface WeatherValues {
  readonly windStrength: number;
  readonly degrees: number;
}

export interface WeatherSnapshot extends WeatherValues {
  readonly cycle: number;
  readonly season: SeasonName;
}

export interface WeatherOverride extends WeatherValues {
  readonly enabled: boolean;
}

export type WeatherProperty = keyof WeatherValues;
export type ModifierMode = "absolute" | "proportional";
export type ModifierLifetime =
  | { readonly type: "while-source-alive" }
  | { readonly type: "cycles"; readonly duration: number }
  | { readonly type: "permanent" };

export interface ModifierDefinition {
  readonly property: WeatherProperty;
  readonly mode: ModifierMode;
  readonly value: number;
}
