import type { ErrorCode } from "./errors";

/**
 * Faits ponctuels envoyés par le serveur. Rien ici n'est conservé : ce qu'un
 * joueur qui se reconnecte doit retrouver est dans l'état (`schema/`).
 */
/**
 * Sort d'une carte que son auteur a demandé de garder : gardée, collection
 * pleine, ou base injoignable.
 */
export type CardSaveResult = "saved" | "full" | "unavailable";

export interface ServerEvents {
  /** À l'émetteur seul : sa commande n'a rien changé. */
  commandRejected: { commandId: string; code: ErrorCode };
  /** À l'émetteur seul : sa carte est posée. */
  cardPlayed: { commandId: string; cardId: string };
  /** À l'émetteur seul : sa carte est créée, et dans sa main. */
  cardCreated: { commandId: string; cardId: string };
  /**
   * À l'émetteur seul : ce qu'a donné la garde de sa carte créée pour son
   * compte. Gardée ou non, elle reste en main.
   */
  cardSaved: { cardId: string; result: CardSaveResult };
  /**
   * À celui qui vient de ramasser un pickup : la carte qu'il gagne, déjà dans
   * sa main, et la case où était le pickup.
   */
  lootPicked: { cardId: string; x: number; y: number };
  /** À tous : la carte vient d'être vidée. */
  mapCleared: Record<string, never>;
}

export type ServerEventName = keyof ServerEvents;
