import type { CardId } from "@/shared/cards/Card.type";
import type { CustomCardDraft } from "@/shared/cards/CustomCard";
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
  /** Cartes créées par les joueurs, ajoutées au catalogue au lancement. */
  customCards?: ReadonlyArray<CustomCardDraft>;
  /**
   * Cartes en main de chaque joueur au lancement ; par défaut, la carte
   * « Birth pattern » de chaque famille jouable.
   */
  initialHand?: ReadonlyArray<CardId>;
}
