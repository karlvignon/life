import { SelectedPlayerResource } from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { HoveredGridCellResource } from "../../Map/main";
import { MAP_SYSTEMS } from "../../Map/main";
import { CardHandComponentType } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
import { CardUiEvents } from "../Resources/CardUiEvents.resource";
import { CARDS_SYSTEMS } from "../SystemNames";
import { isCardInHand } from "../Utilities/CardHand";
import { selectedPlayerHand } from "../Utilities/SelectedHand";

/**
 * État d'interface du joueur local : carte choisie, case visée.
 * Ne décide de rien : ce qui est jouable se vérifie à la commande.
 */
export class CardSelectionInputSystem implements System {
  readonly name = CARDS_SYSTEMS.selectionInput;
  readonly phase = SystemPhase.Input;
  readonly after = [MAP_SYSTEMS.hoverInput] as const;
  readonly reads = [
    CardUiEvents.resource,
    CardCatalogResource,
    CardHandComponentType,
    HoveredGridCellResource,
    SelectedPlayerResource,
  ] as const;
  readonly writes = [CardSelectionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const events = CardUiEvents.of(world);
    const catalog = world.resources.get(CardCatalogResource);
    const selection = world.resources.get(CardSelectionResource);

    // Seules les cartes en main du joueur actif se choisissent. La famille
    // sélectionnée suit la carte choisie.
    const hand = selectedPlayerHand(world);
    for (const { cardId } of events.read("card:select")) {
      const card = isCardInHand(hand, cardId)
        ? catalog.getCard(cardId)
        : undefined;
      const family = card && catalog.getFamily(card.familyId);
      if (!card || !family) continue;
      selection.setSelectedFamily(family);
      selection.toggleSelectedCard(card);
    }
    // Une carte retirée de la main, ou restée chez un autre joueur, ne reste
    // pas sélectionnée.
    const selectedCardId = selection.getSelectedCardId();
    if (selectedCardId !== null && !isCardInHand(hand, selectedCardId)) {
      selection.clearSelectedCard();
    }

    selection.setPreviewOrigin(
      world.resources.get(HoveredGridCellResource).position,
    );
  }
}
