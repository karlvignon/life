import { defineRoom, defineServer, LobbyRoom } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { MATCH_LIST_ROOM, MATCH_ROOM } from "@/shared/contracts/rooms";
import { httpRoutes } from "./http/routes";
import { authenticated } from "./rooms/authenticated";
import { createLobbyPolicy } from "./rooms/lobby/LobbyPolicy";
import { matchRoom } from "./rooms/MatchRoom";
import type { Services } from "./services/services";

export interface GameServerOptions {
  /** Serveur de développement : lobbies configurables, commandes de réglage. */
  readonly dev: boolean;
  /** Ce qui survit aux parties : comptes, jetons, cartes créées, decks. */
  readonly services: Services;
  /**
   * Faux dans un test : ni bannière, ni arrêt du processus quand le serveur
   * s'arrête.
   */
  readonly standalone?: boolean;
}

/**
 * Le serveur de jeu, prêt à écouter. Il déclare les routes de compte et de
 * collection, les rooms de partie, et la room de Colyseus qui en diffuse la liste en direct.
 * Aucune room ne s'ouvre sans compte.
 */
export function createGameServer({
  dev,
  services,
  standalone = true,
}: GameServerOptions) {
  return defineServer({
    transport: new WebSocketTransport(),
    greet: standalone,
    gracefullyShutdown: standalone,
    routes: httpRoutes(services),
    rooms: {
      [MATCH_ROOM]: defineRoom(
        matchRoom(createLobbyPolicy({ dev }), services),
      ).enableRealtimeListing(),
      [MATCH_LIST_ROOM]: defineRoom(authenticated(LobbyRoom, services.auth)),
    },
  });
}
