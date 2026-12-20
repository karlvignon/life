import type { CardId } from "../Types/CardUi.type";
import type { Card } from "./Card";

/**
 * Cartes qu'un joueur a réellement en main, dans l'ordre où il les a reçues.
 * Une carte n'y figure qu'une fois : son id suffit à la désigner.
 * `revision` change à chaque ajout ou retrait.
 */
export class CardHand {
  private readonly cardsById = new Map<CardId, Card>();
  private currentRevision = 0;

  constructor(cards: Iterable<Card> = []) {
    for (const card of cards) this.cardsById.set(card.id, card);
  }

  get revision(): number {
    return this.currentRevision;
  }

  get cards(): ReadonlyArray<Card> {
    return [...this.cardsById.values()];
  }

  get size(): number {
    return this.cardsById.size;
  }

  has(cardId: CardId): boolean {
    return this.cardsById.has(cardId);
  }

  get(cardId: CardId): Card | undefined {
    return this.cardsById.get(cardId);
  }

  /** Ajoute la carte en fin de main ; false si elle y est déjà. */
  add(card: Card): boolean {
    if (this.cardsById.has(card.id)) return false;
    this.cardsById.set(card.id, card);
    this.currentRevision++;
    return true;
  }

  /** Retire la carte de cet id ; false si elle n'est pas en main. */
  remove(cardId: CardId): boolean {
    if (!this.cardsById.delete(cardId)) return false;
    this.currentRevision++;
    return true;
  }
}
