import type { EntityId } from "./EntityId";

export class EntityManager {
  private nextId = 1;
  private readonly alive = new Set<EntityId>();
  private readonly reserved = new Set<EntityId>();

  create(): EntityId {
    const entity = this.reserve();
    this.activate(entity);
    return entity;
  }

  /** Réserve immédiatement un ID pour qu'un CommandBuffer puisse le référencer. */
  reserve(): EntityId {
    if (this.nextId > Number.MAX_SAFE_INTEGER) {
      throw new RangeError("EntityId space exhausted");
    }

    const entity = this.nextId++ as EntityId;
    this.reserved.add(entity);
    return entity;
  }

  activate(entity: EntityId): void {
    if (!this.reserved.delete(entity)) {
      throw new Error(`Entity ${entity} is not reserved`);
    }
    this.alive.add(entity);
  }

  cancelReservation(entity: EntityId): boolean {
    return this.reserved.delete(entity);
  }

  exists(entity: EntityId): boolean {
    return this.alive.has(entity);
  }

  isReserved(entity: EntityId): boolean {
    return this.reserved.has(entity);
  }

  destroy(entity: EntityId): boolean {
    return this.alive.delete(entity);
  }

  *entities(): IterableIterator<EntityId> {
    yield* this.alive;
  }

  clear(): void {
    this.alive.clear();
    this.reserved.clear();
  }
}
