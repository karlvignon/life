import { CardUiEvents } from "../Resources/CardUiEvents.resource";
import { cardPowersOfFamily } from "@/server/src/content/cards/CardPower";
import { cardDraftCells } from "@/server/src/content/cards/CustomCard";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardCommandQueueResource } from "../Resources/CardCommandQueue.resource";
import { CARDS_SYSTEMS } from "../SystemNames";
import { CardCreatorResource } from "../Resources/CardCreator.resource";
import { CardHandComponentType } from "../Components/CardHand.component";
import { isCardInHand, isOwnCard } from "../Utilities/CardHand";
import { selectedPlayerHand } from "../Utilities/SelectedHand";
import {
  PlayerIdentityComponentType,
  selectedPlayer,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";

/**
 * Applique les gestes du joueur dans le créateur de carte : un brouillon,
 * état d'interface. À la validation, il part en commande `create-card`. Le
 * retrait d'une carte créée part d'ici aussi, en commande `discard-card`.
 */
export class CardCreatorInputSystem implements System {
  readonly name = CARDS_SYSTEMS.creatorInput;
  readonly phase = SystemPhase.Input;
  readonly reads = [
    CardUiEvents.resource,
    CardCatalogResource,
    CardHandComponentType,
    PlayerIdentityComponentType,
    SelectedPlayerResource,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [CardCreatorResource, CardCommandQueueResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const events = CardUiEvents.of(world);
    const creator = world.resources.get(CardCreatorResource);
    const catalog = world.resources.get(CardCatalogResource);

    if (events.read("card-creator:open").length > 0) creator.open();
    const hand = selectedPlayerHand(world);
    for (const { cardId } of events.read("card-creator:edit")) {
      // Seule une carte en main que le créateur sait dessiner s'y ouvre.
      const card = isCardInHand(hand, cardId)
        ? catalog.getCard(cardId)
        : undefined;
      const cells = card && cardDraftCells(card);
      if (!card || !cells) continue;
      creator.open({
        cardId,
        label: card.label,
        cells,
        replaceable: isOwnCard(hand, cardId),
      });
    }
    if (events.read("card-creator:save").length > 0) creator.toggleSave();

    for (const { familyId } of events.read("card-creator:family")) {
      if (catalog.getFamily(familyId)?.creatable) {
        creator.selectFamily(familyId);
      }
    }
    for (const { essenceId } of events.read("card-creator:essence")) {
      // Seules les essences assignables de la famille choisie sont acceptées.
      const family =
        creator.selectedFamilyId === null
          ? undefined
          : catalog.getFamily(creator.selectedFamilyId);
      if (
        essenceId === null ||
        family?.assignableEssences.some(({ id }) => id === essenceId)
      ) {
        creator.selectEssence(essenceId);
      }
    }
    for (const { powerId } of events.read("card-creator:power")) {
      // Seuls les pouvoirs ouverts à la famille choisie sont acceptés.
      if (
        creator.selectedFamilyId !== null &&
        cardPowersOfFamily(creator.selectedFamilyId).some(
          ({ id }) => id === powerId,
        )
      ) {
        creator.togglePower(powerId);
      }
    }
    for (const { x, y } of events.read("card-creator:cell")) {
      creator.toggleCell(x, y);
    }

    if (
      events.read("card-creator:validate").length > 0 &&
      creator.isOpen &&
      creator.issues.length === 0
    ) {
      // Cards recrée la carte depuis ses cellules : identifiant et coût ne
      // viennent pas d'ici.
      const edited = creator.editedCard;
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "create-card",
        playerId: selectedPlayer(world).playerId,
        cells: creator.cells,
        ...(edited && { editedCardId: edited.cardId }),
        ...(creator.isSaved && { save: true }),
      });
      creator.close();
    }

    for (const { cardId } of events.read("card:discard")) {
      // Le serveur en décide : une carte verrouillée reste en main.
      if (!isOwnCard(hand, cardId)) continue;
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "discard-card",
        playerId: selectedPlayer(world).playerId,
        cardId,
      });
    }

    if (events.read("card-creator:close").length > 0) creator.close();
  }
}
