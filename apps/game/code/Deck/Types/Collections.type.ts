import type {
  CollectionDto,
  CollectionErrorCode,
} from "@/server/src/contracts/collection";
import type { CardId } from "@/server/src/content/cards/Card.type";

/** Les cartes créées d'un compte et son deck, tels que le serveur les garde. */
export type Collection = CollectionDto;

/** Ce qu'a donné une demande sur la collection. */
export type CollectionOutcome =
  | { readonly ok: true; readonly collection: Collection }
  | { readonly ok: false; readonly issue: CollectionErrorCode };

/**
 * La collection et le deck du compte connecté, auprès du serveur. Chaque
 * demande répond la collection à jour ; un serveur injoignable est un refus
 * comme un autre (`unavailable`).
 */
export interface Collections {
  load(): Promise<CollectionOutcome>;
  /** Remplace le deck du compte par ces cartes, dans cet ordre. */
  saveDeck(cardIds: ReadonlyArray<CardId>): Promise<CollectionOutcome>;
  /** Ne garde plus cette carte créée. */
  removeCard(cardId: CardId): Promise<CollectionOutcome>;
}
