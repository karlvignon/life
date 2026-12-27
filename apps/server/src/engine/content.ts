import { createCustomCard } from "@/shared/content/cards/CustomCard";
import {
  createMatchContent,
  type MatchContent,
} from "@/shared/content/matchContent";
import type { CardsState } from "./cards/cards";
import type { MatchRules } from "./rules";

/** Ce dont le contenu d'une partie se déduit : ses règles, ses cartes créées. */
export interface ContentSource {
  readonly rules: MatchRules;
  readonly cards: CardsState;
}

interface Resolved {
  readonly content: MatchContent;
  /** Nombre de cartes créées déjà entrées au catalogue. */
  created: number;
}

const resolved = new WeakMap<ContentSource, Resolved>();

/**
 * Contenu de la partie : catalogues de comportements, d'essences et de
 * cartes, équilibrage, pour son type de grille. Fonction pure de l'état (ses règles et ses cartes
 * créées), mémorisée par état : l'état reste une donnée, sans classe ni
 * fonction, et un état recopié retrouve le même contenu.
 */
export function matchContent(state: ContentSource): MatchContent {
  let entry = resolved.get(state);
  if (!entry || entry.created > state.cards.created.length) {
    entry = { content: build(state.rules), created: 0 };
    resolved.set(state, entry);
  }
  while (entry.created < state.cards.created.length) {
    entry.content.cards.addCard(
      createCustomCard(
        state.cards.created[entry.created]!,
        state.rules.grid.kind,
      ),
    );
    entry.created++;
  }
  return entry.content;
}

function build(rules: MatchRules): MatchContent {
  return createMatchContent(
    { birthShapes: rules.birthShapes, growthCycles: rules.growthCycles },
    rules.extraBehaviors,
    rules.grid.kind,
  );
}
