import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";

/** Règles de partie des cartes : elles font autorité sur tout coût. */
export interface CardRules {
  /** Les cartes se jouent sans dépenser de stamina. */
  staminaCostsDisabled: boolean;
}

export interface CardsState {
  rules: CardRules;
  /**
   * Cartes créées par les joueurs, dans l'ordre où la partie les a connues.
   * Le brouillon suffit à refaire la carte, chez le serveur comme chez un
   * client : le catalogue de la partie s'en déduit.
   */
  created: CustomCardDraft[];
  /** Exemplaires de cartes behavior déjà donnés : le numéro du dernier. */
  copies: number;
}

export function createCards(rules: Partial<CardRules> = {}): CardsState {
  return {
    rules: { staminaCostsDisabled: false, ...rules },
    created: [],
    copies: 0,
  };
}
