import type { AttributeId } from "@/server/src/content/attributes";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { EntityId } from "../../Core/ECS/EntityId";

/** Attributs d'une cellule qui viennent de changer, base ou modificateurs. */
export interface CellAttributeChange {
  readonly entity: EntityId;
  readonly attributes: ReadonlySet<AttributeId>;
}

/**
 * Les valeurs de cellule qui viennent de changer, base ou modificateurs,
 * notées par la réplication. Le rendu vide `drain()` pour redessiner les
 * cellules concernées.
 *
 * État transitoire : une entité notée peut avoir disparu quand le rendu
 * passe, à lui de le vérifier.
 */
export class AttributeChangeLog {
  private readonly changes = new Map<EntityId, Set<AttributeId>>();

  get size(): number {
    return this.changes.size;
  }

  mark(entity: EntityId, attribute: AttributeId): void {
    const attributes = this.changes.get(entity);
    if (attributes) attributes.add(attribute);
    else this.changes.set(entity, new Set([attribute]));
  }

  drain(): ReadonlyArray<CellAttributeChange> {
    const changes = [...this.changes].map(([entity, attributes]) => ({
      entity,
      attributes,
    }));
    this.changes.clear();
    return changes;
  }
}

export const AttributeChangeLogResource = defineResource<AttributeChangeLog>(
  "attributes.change-log",
);
