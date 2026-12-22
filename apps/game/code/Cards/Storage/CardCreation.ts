import type { CardId } from "@/shared/cards/Card.type";
import { createCustomCard } from "@/shared/cards/CustomCard";
import { PlayerIndexResource } from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import { CardHandComponentType } from "../Components/CardHand.component";
import {
  type CardCatalog,
  CardCatalogResource,
} from "../Resources/CardCatalog.resource";
import type { CardCommand } from "../Resources/CardCommandQueue.resource";
import { addCardToHand } from "../Utilities/CardHand";

export type CardCreationResult =
  | { readonly accepted: true; readonly cardId: CardId }
  | { readonly accepted: false; readonly reason: string };

type CreateCardCommand = Extract<CardCommand, { kind: "create-card" }>;

/**
 * Crée la carte dessinée par un joueur et la lui met en main. Le brouillon
 * est revalidé et son coût recalculé depuis ses cellules ; l'identifiant est
 * attribué ici.
 *
 * Mutation directe du catalogue : à appeler depuis `commands.defer`, pour
 * qu'une phase qui échoue ne laisse pas de carte derrière elle.
 */
export function createPlayerCard(
  world: World,
  { playerId, cells }: CreateCardCommand,
): CardCreationResult {
  const player = world.resources.get(PlayerIndexResource).get(playerId);
  const hand =
    player === undefined
      ? undefined
      : world.getComponent(player, CardHandComponentType);
  if (!hand) return { accepted: false, reason: "unknown-player" };

  const catalog = world.resources.get(CardCatalogResource);
  const number = nextCustomCardNumber(catalog);
  try {
    const card = catalog.addCard(
      createCustomCard({
        id: customCardId(number),
        label: `Custom ${number}`,
        cells,
      }),
    );
    addCardToHand(hand, card.id);
    return { accepted: true, cardId: card.id };
  } catch (error) {
    return {
      accepted: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

function customCardId(number: number): CardId {
  return `custom:${number}`;
}

function nextCustomCardNumber(catalog: CardCatalog): number {
  let number = 1;
  while (catalog.getCard(customCardId(number))) number++;
  return number;
}
