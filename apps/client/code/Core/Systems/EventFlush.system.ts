import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";
import { FrameEventQueuesResource } from "../Events/FrameEvents";
import { CORE_SYSTEMS } from "../SystemNames";

/**
 * Vide les files d'événements en toute fin de frame : un événement vit une
 * frame, dans le monde de l'autorité comme dans celui d'une réplique.
 */
export class EventFlushSystem implements System {
  readonly name = CORE_SYSTEMS.eventFlush;
  readonly phase = SystemPhase.Render;
  readonly priority = 1_000;
  readonly writes = [FrameEventQueuesResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    for (const queue of world.resources.get(FrameEventQueuesResource)) {
      queue.clear();
    }
  }
}
