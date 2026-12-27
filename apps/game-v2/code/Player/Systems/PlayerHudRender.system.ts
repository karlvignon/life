import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  StaminaComponentType,
} from "@/client/code/Core/Contracts/Player.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { PlayerViewResource } from "../Resources/PlayerView.resource";

/** Publie le joueur actif et sa stamina, quand ils changent. */
export class PlayerHudRenderSystem implements System {
  readonly name = "player.hud-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    StaminaComponentType,
  ] as const;
  readonly writes = [PlayerViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const { ui } = world.resources.get(PlayerViewResource);
    const { entity } = world.resources.get(SelectedPlayerResource);
    ui.selectedPlayerId.set(
      world.requireComponent(entity, PlayerIdentityComponentType).playerId,
    );
    const { current, maximum } = world.requireComponent(
      entity,
      StaminaComponentType,
    );
    const shown = ui.stamina.get();
    if (shown.current !== current || shown.maximum !== maximum) {
      ui.stamina.set({ current, maximum });
    }
  }
}
