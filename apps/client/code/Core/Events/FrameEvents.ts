import { defineResource, type ResourceType } from "../ECS/ComponentType";
import type { World } from "../ECS/World";
import { FrameEventQueue } from "./FrameEventQueue";

/**
 * Files d'événements installées dans ce monde. `core.event-flush` les vide
 * toutes : un événement vit une frame, quelle que soit sa feature.
 */
export const FrameEventQueuesResource = defineResource<Set<{ clear(): void }>>(
  "core.frame-event-queues",
);

/**
 * File d'événements d'une feature, de deux sortes selon l'usage :
 *
 * - intentions de l'interface : les widgets y émettent, la feature
 *   propriétaire est seule à les lire ;
 * - faits : la feature propriétaire est seule à y émettre, qui dépend d'elle
 *   les lit plus tard dans la même frame.
 */
export interface FrameEventChannel<TEventMap extends object> {
  readonly resource: ResourceType<FrameEventQueue<TEventMap>>;
  /** Crée la file au premier appel ; la retrouve ensuite. */
  install(world: World): FrameEventQueue<TEventMap>;
  of(world: World): FrameEventQueue<TEventMap>;
}

export function defineFrameEvents<TEventMap extends object>(
  name: string,
): FrameEventChannel<TEventMap> {
  const resource = defineResource<FrameEventQueue<TEventMap>>(name);
  return Object.freeze({
    resource,
    install(world: World): FrameEventQueue<TEventMap> {
      const existing = world.resources.tryGet(resource);
      if (existing) return existing;
      const queue = new FrameEventQueue<TEventMap>();
      world.resources.add(resource, queue);
      let queues = world.resources.tryGet(FrameEventQueuesResource);
      if (!queues) {
        queues = new Set();
        world.resources.add(FrameEventQueuesResource, queues);
      }
      queues.add(queue);
      return queue;
    },
    of: (world: World) => world.resources.get(resource),
  });
}
