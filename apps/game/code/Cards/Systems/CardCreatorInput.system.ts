import { cardPowersOfFamily } from "@/shared/cards/CardPower";
import { createCustomCard } from "@/shared/cards/CustomCard";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  uiEvents,
  UiEventsResource,
} from "../../Core/Runtime/RuntimeResources";
import {
  CardHandComponentType,
  selectedPlayerHand,
} from "../Components/CardHand.component";
import {
  CardCatalogResource,
  type CardCatalog,
} from "../Resources/CardCatalog.resource";
import { CardCreatorResource } from "../Resources/CardCreator.resource";
import type { CellCreatorEventMap } from "../Types/CardUi.type";

/**
 * Applique les gestes du joueur dans le créateur de carte. À la validation,
 * la carte rejoint le catalogue puis la main du joueur actif.
 */
export class CardCreatorInputSystem implements System {
  readonly name = "cards.creator-input";
  readonly phase = SystemPhase.Input;
  readonly reads = [UiEventsResource] as const;
  readonly writes = [
    CardCreatorResource,
    CardCatalogResource,
    CardHandComponentType,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const events = uiEvents<CellCreatorEventMap>(world);
    const creator = world.resources.get(CardCreatorResource);
    const catalog = world.resources.get(CardCatalogResource);

    if (events.read("card-creator:open").length > 0) creator.open();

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
      const number = nextCustomCardNumber(catalog);
      const card = catalog.addCard(
        createCustomCard(
          creator.toDraft(customCardId(number), `Custom ${number}`),
        ),
      );
      selectedPlayerHand(world).add(card);
      creator.close();
    }

    if (events.read("card-creator:close").length > 0) creator.close();
  }
}

function customCardId(number: number): string {
  return `custom:${number}`;
}

function nextCustomCardNumber(catalog: CardCatalog): number {
  let number = 1;
  while (catalog.getCard(customCardId(number))) number++;
  return number;
}
