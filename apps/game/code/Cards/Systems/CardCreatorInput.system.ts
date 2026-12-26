import { CardUiEvents } from "../Resources/CardUiEvents.resource";
import { cardPowersOfFamily } from "@/server/src/content/cards/CardPower";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardCommandQueueResource } from "../Resources/CardCommandQueue.resource";
import { CARDS_SYSTEMS } from "../SystemNames";
import { CardCreatorResource } from "../Resources/CardCreator.resource";
import {
  PlayerIdentityComponentType,
  selectedPlayer,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";

/**
 * Applique les gestes du joueur dans le créateur de carte : un brouillon,
 * état d'interface. À la validation, il part en commande `create-card`.
 */
export class CardCreatorInputSystem implements System {
  readonly name = CARDS_SYSTEMS.creatorInput;
  readonly phase = SystemPhase.Input;
  readonly reads = [
    CardUiEvents.resource,
    CardCatalogResource,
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
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "create-card",
        playerId: selectedPlayer(world).playerId,
        cells: creator.cells,
      });
      creator.close();
    }

    if (events.read("card-creator:close").length > 0) creator.close();
  }
}
