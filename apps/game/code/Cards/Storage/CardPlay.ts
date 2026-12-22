import type { CellOffset } from "@/shared/contracts/Grid";
import {
  PlayerIndexResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { World } from "../../Core/ECS/World";
import { placeCells, validateSeeding } from "../../Map/main";
import { StaminaLedgerResource } from "../../Player/main";
import { CardHandComponentType } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import type { CardCommand } from "../Resources/CardCommandQueue.resource";
import type { CardPlayRejection } from "../Resources/CardFacts.resource";
import { CardRulesResource } from "../Resources/CardRules.resource";
import { isCardInHand } from "../Utilities/CardHand";
import {
  CELL_ROTATIONS,
  projectCard,
  toPlacementRequest,
} from "../Utilities/CardPlacement";

export type CardPlayResult =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: CardPlayRejection };

type PlayCardCommand = Extract<CardCommand, { kind: "play-card" }>;

/**
 * Joue une carte, en entier ou pas du tout. Rien de la commande n'est cru :
 * la main, le coût et l'équipe se lisent dans le monde, le motif dans le
 * catalogue, et Map revalide la pose.
 *
 * Ordre des refus : la commande, la possession, la règle de pose, puis le
 * paiement. Un refus dit d'abord pourquoi le motif ne tient pas.
 *
 * Débit, cellules et retrait de la carte passent par `commands` : ils
 * s'annulent ensemble si la phase échoue.
 */
export function playCard(
  world: World,
  commands: CommandBuffer,
  { playerId, cardId, origin, rotation }: PlayCardCommand,
): CardPlayResult {
  if (!isCell(origin) || !CELL_ROTATIONS.includes(rotation)) {
    return reject("invalid-command");
  }
  const player = world.resources.get(PlayerIndexResource).get(playerId);
  if (player === undefined) return reject("unknown-player");
  const hand = world.getComponent(player, CardHandComponentType);
  if (!hand || !isCardInHand(hand, cardId)) return reject("not-in-hand");
  const card = world.resources.get(CardCatalogResource).getCard(cardId);
  if (!card) return reject("unknown-card");

  const { teamId } = world.requireComponent(
    player,
    TeamMembershipComponentType,
  );
  const request = toPlacementRequest(projectCard(card, origin, rotation), {
    playerId,
    teamId,
  });
  const validation = validateSeeding(world, request.cells, request.template);
  if (!validation.accepted) return validation;

  const cost = world.resources.get(CardRulesResource).staminaCostsDisabled
    ? 0
    : card.staminaCost;
  const ledger = world.resources.get(StaminaLedgerResource);
  if (!ledger.canSpend(world, playerId, cost)) {
    return reject("insufficient-stamina");
  }
  if (!placeCells(world, commands, request).accepted) {
    return reject("invalid-placement");
  }
  ledger.spend(world, commands, playerId, cost);
  if (card.consumable) {
    // Retirée tout de suite : un second clic de la même frame ne la rejoue
    // pas. Rendue si la phase échoue.
    const previous = hand.cardIds;
    commands.stageResourceMutation(
      () => {
        hand.cardIds = Object.freeze(previous.filter((id) => id !== cardId));
        hand.revision++;
      },
      () => {
        hand.cardIds = previous;
        hand.revision++;
      },
    );
  }
  return { accepted: true };
}

function reject(reason: CardPlayRejection): CardPlayResult {
  return { accepted: false, reason };
}

function isCell(origin: CellOffset | undefined): origin is CellOffset {
  return (
    origin !== undefined &&
    Number.isSafeInteger(origin.x) &&
    Number.isSafeInteger(origin.y)
  );
}
