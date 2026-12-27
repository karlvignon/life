import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { DeltaTimeResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { DevUIViewResource } from "../Resources/DevUIView.resource";
import { DevUIViewDataResource } from "@/client/code/DevTools/Resources/DevUIViewData.resource";

/**
 * Dessine la vue extraite ; ne lit ni n'écrit aucun état de jeu. Le temps de
 * la frame ne sert qu'à faire glisser le pliage du panneau.
 */
export class DevUIRenderSystem implements System {
  readonly name = "dev-tools.ui-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [DevUIViewDataResource, DeltaTimeResource] as const;
  readonly writes = [DevUIViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    world.resources
      .get(DevUIViewResource)
      .panel.sync(
        world.resources.get(DevUIViewDataResource),
        world.resources.get(DeltaTimeResource).milliseconds,
      );
  }
}
