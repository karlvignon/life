import type { ComponentType } from "./ComponentType";
import type { EntityId } from "./EntityId";

export type ComponentValue<T> =
  T extends ComponentType<infer TValue> ? TValue : never;

export type QueryRow<TTypes extends readonly ComponentType<unknown>[]> =
  readonly [EntityId, ...{ [K in keyof TTypes]: ComponentValue<TTypes[K]> }];

export interface QuerySource {
  beginQuery(): void;
  endQuery(): void;
  queryEntities(types: readonly ComponentType<unknown>[]): Iterable<EntityId>;
  hasComponent<T>(entity: EntityId, type: ComponentType<T>): boolean;
  getComponent<T>(entity: EntityId, type: ComponentType<T>): T | undefined;
}

export class Query<
  TTypes extends readonly ComponentType<unknown>[],
> implements Iterable<QueryRow<TTypes>> {
  constructor(
    private readonly source: QuerySource,
    private readonly types: TTypes,
    private readonly excluded: readonly ComponentType<unknown>[] = [],
  ) {}

  /** Écarte les entités qui portent l'un de ces composants ou tags. */
  without(...types: readonly ComponentType<unknown>[]): Query<TTypes> {
    return new Query(this.source, this.types, [...this.excluded, ...types]);
  }

  *[Symbol.iterator](): IterableIterator<QueryRow<TTypes>> {
    this.source.beginQuery();
    try {
      for (const entity of this.source.queryEntities(this.types)) {
        if (
          !this.types.every((type) => this.source.hasComponent(entity, type)) ||
          this.excluded.some((type) => this.source.hasComponent(entity, type))
        ) {
          continue;
        }
        const values = this.types.map((type) =>
          this.source.getComponent(entity, type),
        );
        yield [entity, ...values] as unknown as QueryRow<TTypes>;
      }
    } finally {
      this.source.endQuery();
    }
  }
}
