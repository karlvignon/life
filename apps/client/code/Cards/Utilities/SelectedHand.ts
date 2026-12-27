import { SelectedPlayerResource } from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import {
  type CardHandComponent,
  CardHandComponentType,
} from "../Components/CardHand.component";

/**
 * Main du joueur local actif. Pour l'interface seulement : une commande
 * désigne son joueur par `playerId`.
 */
export function selectedPlayerHand(world: World): CardHandComponent {
  return world.requireComponent(
    world.resources.get(SelectedPlayerResource).entity,
    CardHandComponentType,
  );
}
