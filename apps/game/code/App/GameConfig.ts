import type { CoreFeatureConfig } from "../Core/main";
import type { DevOptions } from "../DevTools/main";
import type { MapConfig, MapViewConfig } from "../Map/main";
import type { PlayerConfig } from "../Player/main";
import type { SeasonConfig } from "../Season/main";
import type { WeatherPanelConfig } from "../Weather/main";

export interface GameConfig extends CoreFeatureConfig {
  map?: MapConfig & MapViewConfig;
  weatherPanel?: WeatherPanelConfig;
  devOptions?: DevOptions;
  season?: SeasonConfig;
  /** Surcharge du premier joueur local. */
  player?: PlayerConfig;
}
