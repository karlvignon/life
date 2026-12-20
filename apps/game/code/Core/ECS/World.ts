import { ComponentStore } from "./ComponentStore";
import type { ComponentType } from "./ComponentType";
import { EntityManager } from "./EntityManager";
import type { EntityId } from "./EntityId";
import { Query, type QuerySource } from "./Query";
import { ResourceStore } from "./ResourceStore";
import { CommandBuffer } from "./CommandBuffer";

export class World implements QuerySource {
  readonly entities = new EntityManager();
  readonly resources = new ResourceStore();

  private readonly componentStores = new Map<symbol, ComponentStore<unknown>>();
  private queryDepth = 0;

  createEntity(): EntityId {
    this.assertStructuralMutationAllowed();
    return this.entities.create();
  }

  destroyEntity(entity: EntityId): boolean {
    this.assertStructuralMutationAllowed();
    if (!this.entities.destroy(entity)) {
      return false;
    }
    for (const store of this.componentStores.values()) {
      store.delete(entity);
    }
    return true;
  }

  addComponent<T>(
    entity: EntityId,
    type: ComponentType<T>,
    component: T,
  ): void {
    this.assertEntityExists(entity);
    const store = this.getOrCreateStore(type);
    if (!store.has(entity)) {
      this.assertStructuralMutationAllowed();
    }
    store.set(entity, component);
  }

  removeComponent<T>(entity: EntityId, type: ComponentType<T>): boolean {
    const store = this.getStore(type);
    if (!store?.has(entity)) {
      return false;
    }
    this.assertStructuralMutationAllowed();
    return store.delete(entity);
  }

  hasComponent<T>(entity: EntityId, type: ComponentType<T>): boolean {
    return this.getStore(type)?.has(entity) ?? false;
  }

  getComponent<T>(entity: EntityId, type: ComponentType<T>): T | undefined {
    return this.getStore(type)?.get(entity);
  }

  requireComponent<T>(entity: EntityId, type: ComponentType<T>): T {
    const component = this.getComponent(entity, type);
    if (component === undefined) {
      throw new Error(
        `Entity ${entity} does not have component ${type.description}`,
      );
    }
    return component;
  }

  query<TTypes extends readonly ComponentType<unknown>[]>(
    ...types: TTypes
  ): Query<TTypes> {
    if (types.length === 0) {
      throw new Error("A query needs at least one component type");
    }
    return new Query(this, types);
  }

  commands(): CommandBuffer {
    return new CommandBuffer(this);
  }

  beginQuery(): void {
    this.queryDepth++;
  }

  endQuery(): void {
    this.queryDepth--;
  }

  queryEntities(types: readonly ComponentType<unknown>[]): Iterable<EntityId> {
    let smallest: ComponentStore<unknown> | undefined;
    for (const type of types) {
      const store = this.getStore(type);
      if (!store) {
        return [];
      }
      if (!smallest || store.size < smallest.size) {
        smallest = store;
      }
    }
    return smallest?.entities() ?? [];
  }

  clear(): void {
    this.assertStructuralMutationAllowed();
    this.entities.clear();
    for (const store of this.componentStores.values()) {
      store.clear();
    }
    this.componentStores.clear();
    this.resources.clear();
  }

  /** API interne utilisée uniquement par CommandBuffer pendant un flush. */
  reserveEntity(): EntityId {
    return this.entities.reserve();
  }

  /** API interne utilisée uniquement par CommandBuffer pendant un flush. */
  activateReservedEntity(entity: EntityId): void {
    this.assertStructuralMutationAllowed();
    this.entities.activate(entity);
  }

  /** API interne utilisée uniquement par CommandBuffer en cas d'abandon. */
  cancelReservedEntity(entity: EntityId): void {
    this.entities.cancelReservation(entity);
  }

  private getStore<T>(type: ComponentType<T>): ComponentStore<T> | undefined {
    return this.componentStores.get(type.key) as ComponentStore<T> | undefined;
  }

  private getOrCreateStore<T>(type: ComponentType<T>): ComponentStore<T> {
    let store = this.getStore(type);
    if (!store) {
      store = new ComponentStore<T>();
      this.componentStores.set(type.key, store as ComponentStore<unknown>);
    }
    return store;
  }

  private assertEntityExists(entity: EntityId): void {
    if (!this.entities.exists(entity)) {
      throw new Error(`Entity ${entity} does not exist`);
    }
  }

  private assertStructuralMutationAllowed(): void {
    if (this.queryDepth > 0) {
      throw new Error(
        "Structural mutations are forbidden while a query is being iterated; use CommandBuffer",
      );
    }
  }
}
