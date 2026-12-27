import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { PlayerUi } from "../Types/PlayerUi.type";

/** Ce que la vue du joueur publie pour l'interface. */
export interface PlayerView {
  readonly ui: PlayerUi;
}

export const PlayerViewResource = defineResource<PlayerView>("player.view");
