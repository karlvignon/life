declare const entityIdBrand: unique symbol;

/** Identifiant opaque, stable et alloué de façon monotone par EntityManager. */
export type EntityId = number & { readonly [entityIdBrand]: "EntityId" };

export function entityIdToNumber(entity: EntityId): number {
  return entity;
}
