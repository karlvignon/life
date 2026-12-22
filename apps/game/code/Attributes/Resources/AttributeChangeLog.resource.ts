import type { AttributeId } from "@/shared/contracts/Attribute";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { EntityId } from "../../Core/ECS/EntityId";

/** Attributs d'une cellule qui viennent de changer, base ou modificateurs. */
export interface CellAttributeChange {
  readonly entity: EntityId;
  readonly attributes: ReadonlySet<AttributeId>;
}

/**
 * Ce que le moteur d'attributs vient de changer, pour ceux qui l'observent.
 * Le moteur ne redessine rien et ne décide d'aucune mort : il note, et
 *
 * - le rendu vide `drain()` pour redessiner les cellules concernées ;
 * - la règle de mort vide `takeDepleted()` pour faire mourir celles qu'un
 *   invariant a laissées sans vie.
 *
 * État transitoire, jamais sérialisé : une entité notée peut avoir disparu
 * quand l'observateur passe, à lui de le vérifier.
 */
export class AttributeChangeLog {
  private readonly changes = new Map<EntityId, Set<AttributeId>>();
  private readonly depleted = new Set<EntityId>();

  get size(): number {
    return this.changes.size;
  }

  get depletedCount(): number {
    return this.depleted.size;
  }

  mark(entity: EntityId, attribute: AttributeId): void {
    const attributes = this.changes.get(entity);
    if (attributes) attributes.add(attribute);
    else this.changes.set(entity, new Set([attribute]));
  }

  /** La cellule n'a plus de vie sans qu'un effet l'ait frappée. */
  markDepleted(entity: EntityId): void {
    this.depleted.add(entity);
  }

  drain(): ReadonlyArray<CellAttributeChange> {
    const changes = [...this.changes].map(([entity, attributes]) => ({
      entity,
      attributes,
    }));
    this.changes.clear();
    return changes;
  }

  takeDepleted(): ReadonlyArray<EntityId> {
    const entities = [...this.depleted];
    this.depleted.clear();
    return entities;
  }

  clear(): void {
    this.changes.clear();
    this.depleted.clear();
  }
}

export const AttributeChangeLogResource = defineResource<AttributeChangeLog>(
  "attributes.change-log",
);
