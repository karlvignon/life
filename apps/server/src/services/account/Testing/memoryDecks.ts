import type { DeckService } from "../deck.service";

/**
 * Les decks en mémoire, pour les tests qui n'ont pas de base. Mêmes réponses
 * que `createDeckService` : les deux passent la même suite
 * (`accountCardsContract`).
 */
export function memoryDecks(): DeckService {
  const byAccount = new Map<string, string[]>();
  return {
    async find(accountId) {
      const found = byAccount.get(accountId.toLowerCase());
      return found ? [...found] : null;
    },
    async save(accountId, cardIds) {
      byAccount.set(accountId.toLowerCase(), [...cardIds]);
    },
  };
}
