import type { ErrorCode } from "./errors";

/**
 * Faits ponctuels envoyés par le serveur. Rien ici n'est conservé : ce qu'un
 * joueur qui se reconnecte doit retrouver est dans l'état (`schema/`).
 */
export interface ServerEvents {
  /** À l'émetteur seul : sa commande n'a rien changé. */
  commandRejected: { commandId: string; code: ErrorCode };
  /** À l'émetteur seul : sa carte est posée. */
  cardPlayed: { commandId: string; cardId: string };
  /** À l'émetteur seul : sa carte est créée, et dans sa main. */
  cardCreated: { commandId: string; cardId: string };
  /** À tous : la carte vient d'être vidée. */
  mapCleared: Record<string, never>;
}

export type ServerEventName = keyof ServerEvents;
