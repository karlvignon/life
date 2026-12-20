import { selectedPlayer } from "../../Core/Contracts/Player.contract";
import { defineComponent } from "../../Core/ECS/ComponentType";
import type { World } from "../../Core/ECS/World";
import type { CardHand } from "../Model/CardHand";

/** Main de cartes portée par l'entité de chaque joueur. */
export const CardHandComponentType = defineComponent<CardHand>("cards.hand");

/** Main du joueur local qui signe les prochaines poses. */
export function selectedPlayerHand(world: World): CardHand {
  return world.requireComponent(
    selectedPlayer(world).entity,
    CardHandComponentType,
  );
}
