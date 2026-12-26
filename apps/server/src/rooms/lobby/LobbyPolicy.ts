import {
  DEFAULT_LOBBY_CONFIG,
  matchSettingsOf,
  resolveLobbyConfig,
  type LobbyConfig,
} from "../../content/lobbyConfig";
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
  /** Les joueurs de la room peuvent-ils envoyer les commandes de réglage ? */
  readonly devCommands: boolean;
}

export interface LobbyPolicyOptions {
  /** Serveur de développement : configuration libre, commandes de réglage. */
  readonly dev: boolean;
}

/**
 * En dev, un client obtient la room qu'il demande, dans les bornes de
 * chaque réglage. Sinon toutes les rooms ont la configuration par défaut
 * et personne ne règle la partie.
 */
export function createLobbyPolicy({ dev }: LobbyPolicyOptions): LobbyPolicy {
  return {
    resolve: dev ? resolveLobbyConfig : () => DEFAULT_LOBBY_CONFIG,
    matchConfigFor: matchSettingsOf,
    devCommands: dev,
  };
}
