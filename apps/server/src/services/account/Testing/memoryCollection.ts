import type { CustomCardDraft } from "../../../content/cards/CustomCard";
import { COLLECTION_SIZE } from "../../../content/deck";
import type { CollectionService } from "../collection.service";

/**
 * Les cartes créées en mémoire, pour les tests qui n'ont pas de base. Mêmes
 * réponses que `createCollectionService` : les deux passent la même suite
 * (`accountCardsContract`).
 */
export function memoryCollection(): CollectionService {
  /** Dans l'ordre de création. */
  const kept: { accountId: string; card: CustomCardDraft }[] = [];
  const of = (accountId: string) =>
    kept.filter((entry) => entry.accountId === accountId.toLowerCase());
  return {
    async list(accountId) {
      return of(accountId).map(({ card }) => card);
    },
    async add(accountId, card) {
      if (of(accountId).length >= COLLECTION_SIZE) return "full";
      if (kept.some((entry) => entry.card.id === card.id)) return "taken";
      // Ce que le test modifie ensuite ne change pas ce qui est gardé.
      kept.push({
        accountId: accountId.toLowerCase(),
        card: structuredClone(card),
      });
      return "added";
    },
    async remove(accountId, cardId) {
      const index = kept.findIndex(
        (entry) =>
          entry.accountId === accountId.toLowerCase() &&
          entry.card.id === cardId,
      );
      if (index < 0) return false;
      kept.splice(index, 1);
      return true;
    },
  };
}
