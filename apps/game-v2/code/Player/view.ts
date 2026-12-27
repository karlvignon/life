import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  StaminaComponentType,
} from "@/client/code/Core/Contracts/Player.contract";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { PlayerUiEvents } from "@/client/code/Player/Resources/PlayerUiEvents.resource";
import { playerSelectionOptions } from "@/client/code/Player/Utilities/PlayerSelectionOptions";
import { ViewStore } from "../Core/Utilities/ViewStore";
import { PlayerViewResource } from "./Resources/PlayerView.resource";
import { PlayerHudRenderSystem } from "./Systems/PlayerHudRender.system";
import type { PlayerUi } from "./Types/PlayerUi.type";

/**
 * Sélecteur de joueur et jauge de stamina. Rend ce que l'interface lit et
 * peut demander ; `PlayerSelector` et `StaminaGauge` le dessinent.
 */
export function registerPlayerView(runtime: GameRuntime): PlayerUi {
  const world = runtime.world;
  const { entity } = world.resources.get(SelectedPlayerResource);
  const { current, maximum } = world.requireComponent(
    entity,
    StaminaComponentType,
  );
  const ui: PlayerUi = {
    options: playerSelectionOptions(world),
    selectedPlayerId: new ViewStore(
      world.requireComponent(entity, PlayerIdentityComponentType).playerId,
    ),
    stamina: new ViewStore({ current, maximum }),
    events: PlayerUiEvents.of(world),
  };
  runtime
    .addResource(PlayerViewResource, { ui })
    .addSystem(new PlayerHudRenderSystem());
  return ui;
}

export { PlayerSelector } from "./components/player-selector";
export { StaminaGauge } from "./components/stamina-gauge";
export type { PlayerUi } from "./Types/PlayerUi.type";
