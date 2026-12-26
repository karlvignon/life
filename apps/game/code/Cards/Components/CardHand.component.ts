import type { CardId } from "@/server/src/content/cards/Card.type";
import { defineComponent } from "../../Core/ECS/ComponentType";

/**
 * Main de cartes portée par l'entité de chaque joueur. Donnée seule, et
 * sérialisable : des identifiants, que le catalogue résout en cartes. Elle se
 * lit et se modifie par les fonctions de `Utilities/CardHand`.
 */
export interface CardHandComponent {
  /**
   * Cartes réellement en main, dans l'ordre où le joueur les a reçues. Une
   * carte n'y figure qu'une fois. La liste est remplacée à chaque changement,
   * jamais modifiée en place.
   */
  cardIds: ReadonlyArray<CardId>;
  /**
   * Celles que le joueur a créées pendant cette partie : il peut les
   * remplacer et les retirer. Les autres, avec lesquelles il est entré, sont
   * verrouillées.
   */
  ownCardIds: ReadonlyArray<CardId>;
  /** Change à chaque ajout, retrait ou remplacement. */
  revision: number;
}

export const CardHandComponentType =
  defineComponent<CardHandComponent>("cards.hand");
