export type DomainEventChannel = "simulation" | "ui" | "debug";

export interface DomainEvent<
  TType extends string = string,
  TPayload = unknown,
> {
  readonly type: TType;
  readonly payload: TPayload;
  readonly channel: DomainEventChannel;
  readonly sequence: number;
}

type EventKey<TEventMap> = Extract<keyof TEventMap, string>;
type EventHandler<TPayload> = (payload: TPayload) => void;

/** File FIFO vidée explicitement à des points déterministes du scheduler. */
export class DomainEventQueue<TEventMap extends object> {
  private events: DomainEvent[] = [];
  private nextSequence = 1;
  private readonly handlers = new Map<string, Set<EventHandler<unknown>>>();

  get size(): number {
    return this.events.length;
  }

  emit<TKey extends EventKey<TEventMap>>(
    type: TKey,
    payload: TEventMap[TKey],
    channel: DomainEventChannel = "simulation",
  ): void {
    this.events.push({
      type,
      payload,
      channel,
      sequence: this.nextSequence++,
    });
  }

  on<TKey extends EventKey<TEventMap>>(
    type: TKey,
    handler: EventHandler<TEventMap[TKey]>,
  ): () => void {
    let eventHandlers = this.handlers.get(type);
    if (!eventHandlers) {
      eventHandlers = new Set();
      this.handlers.set(type, eventHandlers);
    }
    eventHandlers.add(handler as EventHandler<unknown>);
    return () => {
      eventHandlers!.delete(handler as EventHandler<unknown>);
      if (eventHandlers!.size === 0) this.handlers.delete(type);
    };
  }

  drain(channel?: DomainEventChannel): readonly DomainEvent[] {
    if (channel === undefined) {
      const drained = this.events;
      this.events = [];
      return drained;
    }

    const drained: DomainEvent[] = [];
    const remaining: DomainEvent[] = [];
    for (const event of this.events) {
      (event.channel === channel ? drained : remaining).push(event);
    }
    this.events = remaining;
    return drained;
  }

  /** Les événements émis par un callback attendent le flush suivant. */
  flush(channel?: DomainEventChannel): readonly DomainEvent[] {
    const drained = this.drain(channel);
    for (const event of drained) {
      const eventHandlers = this.handlers.get(event.type);
      if (!eventHandlers) continue;
      for (const handler of [...eventHandlers]) handler(event.payload);
    }
    return drained;
  }

  clear(): void {
    this.events = [];
    this.handlers.clear();
  }
}
