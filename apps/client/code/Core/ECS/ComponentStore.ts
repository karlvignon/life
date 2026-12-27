import type { EntityId } from "./EntityId";

export class ComponentStore<T> implements Iterable<readonly [EntityId, T]> {
  private readonly values = new Map<EntityId, T>();

  get size(): number {
    return this.values.size;
  }

  has(entity: EntityId): boolean {
    return this.values.has(entity);
  }

  get(entity: EntityId): T | undefined {
    return this.values.get(entity);
  }

  set(entity: EntityId, component: T): T | undefined {
    const previous = this.values.get(entity);
    this.values.set(entity, component);
    return previous;
  }

  delete(entity: EntityId): boolean {
    return this.values.delete(entity);
  }

  clear(): void {
    this.values.clear();
  }

  entities(): IterableIterator<EntityId> {
    return this.values.keys();
  }

  [Symbol.iterator](): IterableIterator<readonly [EntityId, T]> {
    return this.values.entries();
  }
}
