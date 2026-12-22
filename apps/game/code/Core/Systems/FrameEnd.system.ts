import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";
import { FrameEventQueuesResource } from "../Events/FrameEvents";
import {
  FrameStatsResource,
  InputStateResource,
} from "../Runtime/RuntimeResources";

/** Marque le début du rendu pour la mesure du temps de frame. */
export class RenderTimerSystem implements System {
  readonly name = "core.render-timer";
  readonly phase = SystemPhase.Render;
  readonly priority = -1_000;
  readonly writes = [FrameStatsResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    world.resources.get(FrameStatsResource).renderStartedAtMs =
      performance.now();
  }
}

/** Dernier système de la frame : consomme les entrées et intentions lues. */
export class FrameEndSystem implements System {
  readonly name = "core.frame-end";
  readonly phase = SystemPhase.Render;
  readonly priority = 1_000;
  readonly writes = [
    InputStateResource,
    FrameEventQueuesResource,
    FrameStatsResource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const input = world.resources.get(InputStateResource);
    input.pointerPresses.length = 0;
    input.keysPressed.length = 0;
    for (const queue of world.resources.get(FrameEventQueuesResource)) {
      queue.clear();
    }
    const stats = world.resources.get(FrameStatsResource);
    stats.lastRenderDurationMs = performance.now() - stats.renderStartedAtMs;
  }
}
