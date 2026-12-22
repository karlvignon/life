import type { CardId } from "@/shared/cards/Card.type";
import type { CustomCardDraft } from "@/shared/cards/CustomCard";
import type { CardRules } from "../Cards/main";
import type { CoreFeatureConfig } from "../Core/main";
import type { DevOptions } from "../DevTools/main";
import type { MapConfig, MapViewConfig } from "../Map/main";
import type { PlantsBalanceConfig } from "../Plants/main";
import type { PlayerBalanceConfig, PlayerConfig } from "../Player/main";
import type { SeasonConfig } from "../Season/main";
import type { WeatherPanelConfig } from "../Weather/main";

/**
 * Données d'équilibrage de la partie. Chaque valeur appartient à une feature :
 * la racine de composition lui remet sa part.
 */
export type GameDataConfig = PlayerBalanceConfig & PlantsBalanceConfig;

export interface GameConfig extends CoreFeatureConfig {
  gameData?: GameDataConfig;
  map?: MapConfig & MapViewConfig;
  weatherPanel?: WeatherPanelConfig;
  devOptions?: DevOptions;
  season?: SeasonConfig;
  /** Surcharge du premier joueur local. */
  player?: PlayerConfig;
  /** Cartes créées par les joueurs, ajoutées au catalogue au lancement. */
  customCards?: ReadonlyArray<CustomCardDraft>;
  /**
   * Cartes en main de chaque joueur au lancement ; par défaut, celles que
   * leur définition marque `inStartingHand` (Spawn, Birth pattern, ToxicBloom).
   */
  initialHand?: ReadonlyArray<CardId>;
  /** Règles de partie des cartes au lancement ; coûts normaux par défaut. */
  cardRules?: Partial<CardRules>;
}
