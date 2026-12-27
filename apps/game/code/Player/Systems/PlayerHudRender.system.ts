import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  StaminaComponentType,
} from "@/client/code/Core/Contracts/Player.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { DeltaTimeResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { layoutUiLayer } from "../../Core/view";
import { ScreenSizeResource } from "@/client/code/Core/Runtime/ClientResources";
import { PlayerHudViewResource } from "../Resources/PlayerHudView.resource";

export class PlayerHudRenderSystem implements System {
  readonly name = "player.hud-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    StaminaComponentType,
    ScreenSizeResource,
    DeltaTimeResource,
  ] as const;
  readonly writes = [PlayerHudViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(PlayerHudViewResource);
    const screen = world.resources.get(ScreenSizeResource);
    const { entity } = world.resources.get(SelectedPlayerResource);
    const { current, maximum } = world.requireComponent(
      entity,
      StaminaComponentType,
    );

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
      // Un autre joueur : sa stamina s'affiche telle quelle, sans glisser
      // depuis celle du précédent.
      view.stamina.sync({ current, maximum });
      view.renderedPlayer = entity;
      return;
    }
    view.stamina.follow(
      { current, maximum },
      world.resources.get(DeltaTimeResource).milliseconds,
    );
  }
}
