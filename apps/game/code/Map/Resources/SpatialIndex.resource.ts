import {
  CellSpatialResource,
  type CellSpatialAccess,
} from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import { packIndex, type CellIndex } from "../Types/Grid.type";

/** Index sparse bijectif entre une position de grille et une entité vivante. */
export class SpatialIndex implements CellSpatialAccess {
  private readonly byCell = new Map<CellIndex, EntityId>();
  private readonly byEntity = new Map<EntityId, CellIndex>();

  get size(): number {
    return this.byCell.size;
  }

  hasCell(index: CellIndex): boolean {
    return this.byCell.has(index);
  }

  getByIndex(index: CellIndex): EntityId | undefined {
    return this.byCell.get(index);
  }

  getAt(x: number, y: number, width: number): EntityId | undefined {
    return this.byCell.get(packIndex(x, y, width));
  }

  getIndex(entity: EntityId): CellIndex | undefined {
    return this.byEntity.get(entity);
  }

  bind(index: CellIndex, entity: EntityId): void {
    const occupant = this.byCell.get(index);
    if (occupant !== undefined && occupant !== entity) {
      throw new Error(
        `Grid cell ${index} is already occupied by entity ${occupant}`,
      );
    }
    const previousIndex = this.byEntity.get(entity);
    if (previousIndex !== undefined && previousIndex !== index) {
      throw new Error(
        `Entity ${entity} is already indexed at cell ${previousIndex}`,
      );
    }
    this.byCell.set(index, entity);
    this.byEntity.set(entity, index);
  }

  unbindIndex(index: CellIndex): EntityId | undefined {
    const entity = this.byCell.get(index);
    if (entity === undefined) return undefined;
    this.byCell.delete(index);
    this.byEntity.delete(entity);
    return entity;
  }

  unbindEntity(entity: EntityId): CellIndex | undefined {
    const index = this.byEntity.get(entity);
    if (index === undefined) return undefined;
    this.byEntity.delete(entity);
    this.byCell.delete(index);
    return index;
  }

  entries(): ReadonlyArray<readonly [CellIndex, EntityId]> {
    return [...this.byCell.entries()].sort(([left], [right]) => left - right);
  }

  clear(): void {
    this.byCell.clear();
    this.byEntity.clear();
  }
}

export const SpatialIndexResource = CellSpatialResource;
