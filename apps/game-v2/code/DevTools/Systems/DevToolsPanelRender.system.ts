import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { DevUIViewDataResource } from "@/client/code/DevTools/Resources/DevUIViewData.resource";
import { DevToolsViewResource } from "../Resources/DevToolsView.resource";

/**
 * Publie la vue extraite du panneau de debug ; ne lit ni n'écrit aucun état
 * de jeu. Chaque magasin ne réveille l'interface que si ce qu'il montre a
 * changé.
 */
export class DevToolsPanelRenderSystem implements System {
  readonly name = "dev-tools.panel-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [DevUIViewDataResource] as const;
  readonly writes = [DevToolsViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const { ui } = world.resources.get(DevToolsViewResource);
    const view = world.resources.get(DevUIViewDataResource);
    ui.stats.set({
      fps: view.fps,
      averageRenderTimeMs: view.averageRenderTimeMs,
    });
    ui.settings.set(view);
  }
}
