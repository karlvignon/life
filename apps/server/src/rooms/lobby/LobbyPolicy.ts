import {
  DEFAULT_LOBBY_CONFIG,
  fixtureSetupOf,
  gridKindOf,
  matchSettingsOf,
  resolveLobbyConfig,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import { createMapGrid } from "@/shared/content/map/mapGrid";
import {
  planMatchLayout,
  type MatchLayout,
} from "@/shared/content/matchLayout";
import type { PlayerId } from "@/shared/content/players";
import type { MatchConfig } from "../../engine/rules";

/**
 * Ce que le serveur accorde à ceux qui ouvrent une room. C'est ici que se
 * décideront les modes de jeu et les droits d'un compte ; la room, elle,
 * applique sans savoir pourquoi.
 */
export interface LobbyPolicy {
  /**
   * Configuration de la room à créer, d'après ce que demande son premier
   * client. Ce qu'il envoie n'est pas fiable : c'est lu, borné, ou ignoré.
   */
  resolve(requested: unknown): LobbyConfig;
  /**
   * Réglages de la partie que lance une room de cette configuration. Un mode
   * de jeu sera un autre jeu de réglages, choisi ici.
   */
  matchConfigFor(config: LobbyConfig): MatchConfig;
  /**
   * Disposition de départ de cette partie : le spawn de chacun de ses
   * joueurs (donnés dans l'ordre des places) et ses sacred-trees. Les cases
   * sont choisies par les fonctions de positionnement du lobby
   * (`fixtureSetupOf`), avec l'aléa de ce serveur.
   */
  layoutFor(
    config: LobbyConfig,
    playerIds: ReadonlyArray<PlayerId>,
  ): MatchLayout;
  /** Les joueurs de la room peuvent-ils envoyer les commandes de réglage ? */
  readonly devCommands: boolean;
}

export interface LobbyPolicyOptions {
  /** Serveur de développement : configuration libre, commandes de réglage. */
  readonly dev: boolean;
  /**
   * Aléa des dispositions de départ, dans [0, 1[ : `Math.random` par défaut.
   * Un test en donne un qui se répète.
   */
  readonly random?: () => number;
}

/**
 * En dev, un client obtient la room qu'il demande, dans les bornes de
 * chaque réglage. Sinon toutes les rooms ont la configuration par défaut
 * et personne ne règle la partie.
 */
export function createLobbyPolicy({
  dev,
  random = Math.random,
}: LobbyPolicyOptions): LobbyPolicy {
  return {
    resolve: dev ? resolveLobbyConfig : () => DEFAULT_LOBBY_CONFIG,
    matchConfigFor: matchSettingsOf,
    layoutFor: (config, playerIds) =>
      planMatchLayout(fixtureSetupOf(config), {
        grid: createMapGrid(gridKindOf(config), {
          width: config.gridWidth,
          height: config.gridHeight,
        }),
        playerIds,
        random,
      }),
    devCommands: dev,
  };
}
