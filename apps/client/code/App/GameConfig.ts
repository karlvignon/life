import type { PlayerId } from "@/shared/content/players";
import type { GameRulesConfig } from "./GameRules";
import type { CoreClientConfig } from "../Core/main";
import type { DevOptions } from "../DevTools/main";
import type { MapConfig, MapViewConfig } from "../Map/main";
import type { WeatherPanelConfig } from "../Weather/main";

/**
 * Configuration d'un client : les règles de la partie, plus ce qui ne
 * regarde que lui (contrôles, affichage, outils de debug).
 */
export interface GameConfig
  extends CoreClientConfig, Omit<GameRulesConfig, "map"> {
  map?: MapConfig & MapViewConfig;
  weatherPanel?: WeatherPanelConfig;
  devOptions?: DevOptions;
  /**
   * Joueurs que ce client peut incarner ; tout l'effectif par défaut. En
   * ligne, c'est l'autorité qui l'attribue.
   */
  controlledPlayers?: ReadonlyArray<PlayerId>;
}

/** Les règles contenues dans une configuration de client. */
export function gameRulesOf(config: GameConfig): GameRulesConfig {
  return {
    simulation: config.simulation,
    gameData: config.gameData,
    map: config.map && {
      gridWidth: config.map.gridWidth,
      gridHeight: config.map.gridHeight,
      gridKind: config.map.gridKind,
    },
    season: config.season,
    roster: config.roster,
    player: config.player,
    players: config.players,
    customCards: config.customCards,
    initialHand: config.initialHand,
    cardRules: config.cardRules,
    victory: config.victory,
  };
}

/**
 * Configuration d'un client une fois les règles reçues de l'autorité : les
 * siennes sont remplacées en bloc, ses réglages d'affichage sont gardés.
 */
export function withGameRules(
  config: GameConfig,
  rules: GameRulesConfig,
): GameConfig {
  return {
    ...config,
    simulation: rules.simulation,
    gameData: rules.gameData,
    map: {
      cellSize: config.map?.cellSize,
      camera: config.map?.camera,
      tileInfoLayout: config.map?.tileInfoLayout,
      gridWidth: rules.map?.gridWidth,
      gridHeight: rules.map?.gridHeight,
      gridKind: rules.map?.gridKind,
    },
    season: rules.season,
    roster: rules.roster,
    player: rules.player,
    players: rules.players,
    customCards: rules.customCards,
    initialHand: rules.initialHand,
    cardRules: rules.cardRules,
    victory: rules.victory,
  };
}
