type EventKey<TEventMap> = Extract<keyof TEventMap, string>;

/** Côté émission seul : c'est tout ce que reçoivent les renderers. */
export interface EventEmitter<TEventMap extends object> {
  emit<TKey extends EventKey<TEventMap>>(
    type: TKey,
    payload: TEventMap[TKey],
  ): void;
}

/**
 * File d'intentions vidée à chaque fin de frame.
 *
 * Les widgets y déposent des intentions entre deux frames ; les systèmes de la
 * phase Input les lisent, puis `core.event-flush` vide la file. Aucun callback
 * n'est exécuté à l'émission : seul un système réagit à un événement.
 */
export class FrameEventQueue<
  TEventMap extends object,
> implements EventEmitter<TEventMap> {
  private readonly events = new Map<string, unknown[]>();

  emit<TKey extends EventKey<TEventMap>>(
    type: TKey,
    payload: TEventMap[TKey],
  ): void {
    const pending = this.events.get(type);
    if (pending) pending.push(payload);
    else this.events.set(type, [payload]);
  }

  read<TKey extends EventKey<TEventMap>>(
    type: TKey,
  ): ReadonlyArray<TEventMap[TKey]> {
    return (this.events.get(type) ?? EMPTY) as ReadonlyArray<TEventMap[TKey]>;
  }

  get size(): number {
    let size = 0;
    for (const pending of this.events.values()) size += pending.length;
    return size;
  }

  clear(): void {
    this.events.clear();
  }
}

const EMPTY: ReadonlyArray<never> = Object.freeze([]);
