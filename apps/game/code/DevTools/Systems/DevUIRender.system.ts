import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { DevUIViewResource } from "../Resources/DevUIView.resource";
import { DevUIViewDataResource } from "../Resources/DevUIViewData.resource";

/** Dessine la vue extraite ; ne lit ni n'écrit aucun état de jeu. */
export class DevUIRenderSystem implements System {
  readonly name = "dev-tools.ui-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [DevUIViewDataResource] as const;
  readonly writes = [DevUIViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    world.resources
      .get(DevUIViewResource)
      .panel.sync(world.resources.get(DevUIViewDataResource));
  }
}
