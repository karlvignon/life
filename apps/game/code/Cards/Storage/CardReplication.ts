import type { CardId } from "@/shared/content/cards/Card.type";
import {
  createCustomCard,
  type CustomCardDraft,
} from "@/shared/content/cards/CustomCard";
import type { PlayerId } from "@/shared/content/players";
import { PlayerIndexResource } from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import { CardHandComponentType } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import {
  type CardRules,
  CardRulesResource,
} from "../Resources/CardRules.resource";
import { CreatedCardsResource } from "../Resources/CreatedCards.resource";

/** Main d'un joueur telle qu'elle se réplique : des identifiants de carte. */
export interface CardHandReplica {
  readonly playerId: PlayerId;
  readonly cardIds: ReadonlyArray<CardId>;
  /** Celles qu'il a créées pendant cette partie. */
  readonly ownCardIds: ReadonlyArray<CardId>;
}

/** Ce qui se réplique de Cards à chaque pas : les mains et les règles. */
export interface CardsReplica {
  readonly hands: ReadonlyArray<CardHandReplica>;
  readonly rules: Readonly<CardRules>;
}

/**
 * Aligne les mains et les règles d'une réplique. Une main n'est remplacée
 * que si elle diffère : sa révision ne bouge pas pour rien.
 */
export function applyCards(world: World, { hands, rules }: CardsReplica): void {
  const index = world.resources.get(PlayerIndexResource);
  for (const { playerId, cardIds, ownCardIds } of hands) {
    const entity = index.get(playerId);
    const hand =
      entity === undefined
        ? undefined
        : world.getComponent(entity, CardHandComponentType);
    if (
      !hand ||
      (sameCards(hand.cardIds, cardIds) &&
        sameCards(hand.ownCardIds, ownCardIds))
    ) {
      continue;
    }
    hand.cardIds = Object.freeze([...cardIds]);
    hand.ownCardIds = Object.freeze([...ownCardIds]);
    hand.revision++;
  }
  const current = world.resources.get(CardRulesResource);
  current.staminaCostsDisabled = rules.staminaCostsDisabled;
}

/**
 * Ajoute au catalogue d'une réplique les cartes créées qu'il ne connaît pas
 * encore, refaites depuis leur brouillon comme chez l'autorité. Une main qui
 * citait déjà la carte est marquée changée : elle peut enfin l'afficher.
 */
export function applyCreatedCards(
  world: World,
  drafts: ReadonlyArray<CustomCardDraft>,
): void {
  const catalog = world.resources.get(CardCatalogResource);
  const created = world.resources.get(CreatedCardsResource);
  for (const draft of drafts) {
    if (catalog.getCard(draft.id)) continue;
    catalog.addCard(createCustomCard(draft, catalog.gridKind));
    created.push(draft);
    for (const [, hand] of world.query(CardHandComponentType)) {
      if (hand.cardIds.includes(draft.id)) hand.revision++;
    }
  }
}

function sameCards(
  left: ReadonlyArray<CardId>,
  right: ReadonlyArray<CardId>,
): boolean {
  return (
    left.length === right.length &&
    left.every((cardId, position) => cardId === right[position])
  );
}
