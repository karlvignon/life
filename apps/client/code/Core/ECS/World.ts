import { ComponentStore } from "./ComponentStore";
import type { AccessProbe, ComponentType, TagType } from "./ComponentType";
import { EntityManager } from "./EntityManager";
import type { EntityId } from "./EntityId";
import { Query, type QuerySource } from "./Query";
import { ResourceStore } from "./ResourceStore";
import { CommandBuffer } from "./CommandBuffer";

type RemovalObserver = (entity: EntityId, component: unknown) => void;

export class World implements QuerySource {
  readonly entities = new EntityManager();
  readonly resources = new ResourceStore();

  private readonly componentStores = new Map<symbol, ComponentStore<unknown>>();
  private readonly removalObservers = new Map<symbol, RemovalObserver[]>();
  private queryDepth = 0;
  private probe: AccessProbe | null = null;

  /**
   * Sonde d'accès de test : note chaque composant ou ressource touché.
   * Null en jeu.
   */
  get accessProbe(): AccessProbe | null {
    return this.probe;
  }

  set accessProbe(probe: AccessProbe | null) {
    this.probe = probe;
    this.resources.accessProbe = probe;
  }

  createEntity(): EntityId {
    this.assertStructuralMutationAllowed();
    return this.entities.create();
  }

  destroyEntity(entity: EntityId): boolean {
    this.assertStructuralMutationAllowed();
    if (!this.entities.destroy(entity)) {
      return false;
    }
    const removed: Array<() => void> = [];
    for (const [key, store] of this.componentStores) {
      const observers = this.removalObservers.get(key);
      if (observers && store.has(entity)) {
        const component = store.get(entity);
        removed.push(() => {
          for (const observer of observers) observer(entity, component);
        });
      }
      store.delete(entity);
    }
    // L'entité a entièrement disparu quand ses observateurs réagissent.
    for (const notify of removed) notify();
    return true;
  }

  addComponent<T>(
    entity: EntityId,
    type: ComponentType<T>,
    component: T,
  ): void {
    this.probe?.note(type, "write");
    this.assertEntityExists(entity);
    const store = this.getOrCreateStore(type);
    if (!store.has(entity)) {
      this.assertStructuralMutationAllowed();
    }
    store.set(entity, component);
  }

  removeComponent<T>(entity: EntityId, type: ComponentType<T>): boolean {
    this.probe?.note(type, "write");
    const store = this.getStore(type);
    if (!store?.has(entity)) {
      return false;
    }
    this.assertStructuralMutationAllowed();
    const component = store.get(entity) as T;
    store.delete(entity);
    for (const observer of this.removalObservers.get(type.key) ?? []) {
      observer(entity, component);
    }
    return true;
  }

  addTag(entity: EntityId, tag: TagType): void {
    this.addComponent(entity, tag, true);
  }

  /**
   * Réagit au retrait d'un composant, y compris par destruction de son
   * entité : nettoyage, désinscription. L'observateur s'exécute au moment du
   * retrait, donc au flush pour une commande différée. Renvoie de quoi se
   * désabonner.
   */
  observeRemoved<T>(
    type: ComponentType<T>,
    observer: (entity: EntityId, component: T) => void,
  ): () => void {
    const observers = this.removalObservers.get(type.key) ?? [];
    this.removalObservers.set(type.key, observers);
    observers.push(observer as RemovalObserver);
    return () => {
      const index = observers.indexOf(observer as RemovalObserver);
      if (index >= 0) observers.splice(index, 1);
    };
  }

  hasComponent<T>(entity: EntityId, type: ComponentType<T>): boolean {
    this.probe?.note(type, "read");
    return this.getStore(type)?.has(entity) ?? false;
  }

  getComponent<T>(entity: EntityId, type: ComponentType<T>): T | undefined {
    this.probe?.note(type, "read");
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
    if (this.probe) for (const type of types) this.probe.note(type, "read");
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
    this.removalObservers.clear();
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
