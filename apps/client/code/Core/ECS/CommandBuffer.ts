import type { AccessProbe, ComponentType, TagType } from "./ComponentType";
import type { EntityId } from "./EntityId";

type Command = () => void;

export interface CommandWorld {
  reserveEntity(): EntityId;
  activateReservedEntity(entity: EntityId): void;
  cancelReservedEntity(entity: EntityId): void;
  destroyEntity(entity: EntityId): boolean;
  addComponent<T>(entity: EntityId, type: ComponentType<T>, component: T): void;
  removeComponent<T>(entity: EntityId, type: ComponentType<T>): boolean;
  readonly accessProbe?: AccessProbe | null;
}

export class CommandBuffer {
  private queue: Command[] = [];
  private readonly reservations = new Set<EntityId>();
  private stagedRollbacks: Command[] = [];

  constructor(private readonly world: CommandWorld) {}

  get size(): number {
    return this.queue.length;
  }

  createEntity(): EntityId {
    const entity = this.world.reserveEntity();
    this.reservations.add(entity);
    this.queue.push(() => {
      this.world.activateReservedEntity(entity);
      this.reservations.delete(entity);
    });
    return entity;
  }

  destroyEntity(entity: EntityId): this {
    this.queue.push(() => {
      if (this.reservations.delete(entity)) {
        this.world.cancelReservedEntity(entity);
        return;
      }
      this.world.destroyEntity(entity);
    });
    return this;
  }

  addComponent<T>(
    entity: EntityId,
    type: ComponentType<T>,
    component: T,
  ): this {
    this.world.accessProbe?.note(type, "write");
    this.queue.push(() => this.world.addComponent(entity, type, component));
    return this;
  }

  removeComponent<T>(entity: EntityId, type: ComponentType<T>): this {
    this.world.accessProbe?.note(type, "write");
    this.queue.push(() => this.world.removeComponent(entity, type));
    return this;
  }

  addTag(entity: EntityId, tag: TagType): this {
    return this.addComponent(entity, tag, true);
  }

  /** Diffère une mutation de ressource jusqu'au flush de la phase. */
  defer(command: () => void): this {
    const probe = this.world.accessProbe;
    if (!probe) {
      this.queue.push(command);
      return this;
    }
    // La mutation reste attribuée au système qui l'a demandée.
    const scope = probe.capture();
    this.queue.push(() => {
      const previous = probe.enter(scope);
      try {
        command();
      } finally {
        probe.enter(previous);
      }
    });
    return this;
  }

  /**
   * Réserve immédiatement un invariant externe (par exemple un index spatial)
   * et l'annule si la phase abandonne son CommandBuffer.
   */
  stageResourceMutation(apply: () => void, rollback: () => void): this {
    apply();
    this.stagedRollbacks.push(rollback);
    return this;
  }

  flush(): void {
    const commands = this.queue;
    this.queue = [];
    for (const command of commands) {
      command();
    }
    this.stagedRollbacks = [];
  }

  discard(): void {
    for (const rollback of [...this.stagedRollbacks].reverse()) {
      rollback();
    }
    this.stagedRollbacks = [];
    for (const entity of this.reservations) {
      this.world.cancelReservedEntity(entity);
    }
    this.reservations.clear();
    this.queue = [];
  }
}
