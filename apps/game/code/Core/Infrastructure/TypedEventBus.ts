import { EventBus } from "./EventBus";

type EventKey<TEventMap> = Extract<keyof TEventMap, string>;

export class TypedEventBus<TEventMap extends object> {
  private readonly bus = new EventBus();
  private unsubscribers: Array<() => void> = [];

  on<TKey extends EventKey<TEventMap>>(
    event: TKey,
    handler: (payload: TEventMap[TKey]) => void,
  ): () => void {
    const unsubscribe = this.bus.on(event, handler);
    this.unsubscribers.push(unsubscribe);
    return unsubscribe;
  }

  emit<TKey extends EventKey<TEventMap>>(
    event: TKey,
    payload: TEventMap[TKey],
  ): void {
    this.bus.emit(event, payload);
  }

  destroy(): void {
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers = [];
    this.bus.clear();
  }
}

export function createTypedEventBus<
  TEventMap extends object,
>(): TypedEventBus<TEventMap> {
  return new TypedEventBus<TEventMap>();
}
