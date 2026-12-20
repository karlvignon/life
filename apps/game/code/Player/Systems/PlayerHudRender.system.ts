import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { layoutUiLayer } from "../../Core/Rendering/UiLayer";
import { ScreenSizeResource } from "../../Core/Runtime/RuntimeResources";
import { PlayerHudViewResource } from "../Resources/PlayerHudView.resource";

export class PlayerHudRenderSystem implements System {
  readonly name = "player.hud-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    StaminaComponentType,
    ScreenSizeResource,
  ] as const;
  readonly writes = [PlayerHudViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(PlayerHudViewResource);
    const screen = world.resources.get(ScreenSizeResource);
    const { entity } = world.resources.get(SelectedPlayerResource);
    const stamina = world.requireComponent(entity, StaminaComponentType);

    if (view.renderedScreenRevision !== screen.revision) {
      layoutUiLayer(view.layer, screen);
      view.selector.layoutWithinParent(screen);
      view.stamina.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }
    if (view.renderedPlayer !== entity) {
      view.selector.syncSelectedPlayer(
        world.requireComponent(entity, PlayerIdentityComponentType).playerId,
      );
    }
    if (
      view.renderedPlayer !== entity ||
      view.renderedStamina !== stamina.current
    ) {
      view.stamina.sync({ current: stamina.current, maximum: stamina.maximum });
      view.renderedPlayer = entity;
      view.renderedStamina = stamina.current;
    }
  }
}
