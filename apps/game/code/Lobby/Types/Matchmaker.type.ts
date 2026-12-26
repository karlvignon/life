import type { PlayerId } from "@/server/src/content/players";
import type { LobbyConfig } from "@/server/src/content/lobbyConfig";
import type { LobbyView } from "@/server/src/content/lobby";
import type { GameSession } from "../../Net/main";

/** Ce qu'un client sait de sa salle à un instant. */
export interface LobbyMembership {
  readonly view: LobbyView;
  /**
   * Son compte : le joueur qu'il incarne, et ce qui désigne sa place parmi
   * celles de la vue.
   */
  readonly playerId: PlayerId;
}

/**
 * La présence d'un client dans une salle, de son entrée à la fin de la
 * partie. Chaque événement a un seul écouteur ; s'il s'abonne après coup, il
 * reçoit aussitôt ce qui s'est déjà produit.
 */
export interface LobbySession {
  /** `null` tant que l'état de la salle n'est pas arrivé. */
  readonly membership: LobbyMembership | null;
  /** La salle a changé : une place prise, rendue, la partie lancée. */
  onChange(listener: (membership: LobbyMembership) => void): void;
  /** Demande une autre place libre, par son rang, avant le début de la partie. */
  takeSeat(seat: number): void;
  /**
   * Demande au serveur de lancer la partie, pour toute la salle. Sans effet
   * si ce client n'en est pas l'hôte ou s'il manque des joueurs.
   */
  launch(): void;
  /** La partie démarre : voici le lien avec son autorité. */
  onStart(listener: (session: GameSession) => void): void;
  /** La salle est perdue sans que ce client l'ait quittée. */
  onClose(listener: () => void): void;
  /**
   * Quitte la salle. En attente, sa place est rendue ; en partie, son joueur
   * reste le sien.
   */
  leave(): Promise<void>;
}

/**
 * La liste des lobbies du serveur, tenue à jour en direct tant qu'on ne la
 * quitte pas. Mêmes règles d'écoute que `LobbySession`.
 */
export interface LobbyDirectory {
  readonly lobbies: ReadonlyArray<LobbyView>;
  onChange(listener: () => void): void;
  /** La liste est perdue : le serveur ne répond plus. */
  onClose(listener: () => void): void;
  leave(): Promise<void>;
}

/**
 * Comment un client trouve une salle. Une invitation ou une file d'attente
 * seront d'autres méthodes ici ; ce qui suit l'entrée ne change pas.
 */
export interface Matchmaker {
  /**
   * Reprend la place qu'une connexion perdue (ou une page rechargée) a
   * laissée ; `null` s'il n'y en a pas ou si le serveur ne la garde plus.
   */
  resume(): Promise<LobbySession | null>;
  /** Ouvre la liste des lobbies ; elle est déjà remplie à l'arrivée. */
  browse(): Promise<LobbyDirectory>;
  /**
   * Prend la place de ce rang dans ce lobby ; échoue si elle n'est plus
   * libre. Dans une partie lancée, seul un de ses joueurs entre : il y
   * retrouve sa place, quelle que soit celle qu'il désigne.
   */
  join(roomId: string, seat: number): Promise<LobbySession>;
  /** Ouvre un lobby avec cette configuration, si le serveur l'accorde. */
  create(config: LobbyConfig): Promise<LobbySession>;
}
