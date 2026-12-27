import type {
  GameCommand,
  ReplicationFrame,
  SessionWelcome,
} from "./Protocol.type";

/**
 * Lien entre un client et l'autorité de sa partie. C'est le seul endroit où
 * passe le transport : le client reçoit des trames et envoie des commandes,
 * sans savoir par où elles voyagent. En jeu c'est une room du serveur
 * (`Lobby`), dont la session lit l'état synchronisé ; un test peut brancher
 * un moteur dans son propre processus.
 */
export interface GameSession {
  readonly welcome: SessionWelcome;
  /**
   * Fait avancer ce que la session héberge elle-même : l'hôte d'un test en
   * mémoire. Sans effet en ligne, où le serveur a sa propre horloge.
   */
  advance(elapsedMs: number): void;
  /** Retire et renvoie les trames reçues depuis le dernier appel, en ordre. */
  drainFrames(): ReplicationFrame[];
  send(command: GameCommand): void;
  close(): void;
}
