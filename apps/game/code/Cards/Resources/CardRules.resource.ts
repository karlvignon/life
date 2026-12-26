import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Règles de partie des cartes. Elles font autorité : un coût se lit ici et
 * dans le catalogue, jamais dans une commande. Le serveur les change
 * (commande `set-rules`) ; ici, seule la réplication les écrit.
 */
export interface CardRules {
  /** Les cartes se jouent sans dépenser de stamina. */
  staminaCostsDisabled: boolean;
}

export function createCardRules(overrides: Partial<CardRules> = {}): CardRules {
  return { staminaCostsDisabled: false, ...overrides };
}

export const CardRulesResource = defineResource<CardRules>("cards.rules");
