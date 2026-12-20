import {
  CellChangeLogResource,
  type CellChangeLog,
  type CellVisualChange,
} from "../../Core/Contracts/Cell.contract";

export type MapCellChange = CellVisualChange;

/** Flux de deltas compact ; une cellule modifiée plusieurs fois ne garde que son état final. */
export class MapChangeBuffer implements CellChangeLog {
  private readonly pending = new Map<string, MapCellChange>();

  get size(): number {
    return this.pending.size;
  }

  push(change: MapCellChange): void {
    this.pending.set(`${change.x},${change.y}`, Object.freeze({ ...change }));
  }

  snapshot(): ReadonlyArray<MapCellChange> {
    return Object.freeze([...this.pending.values()]);
  }

  drain(): ReadonlyArray<MapCellChange> {
    const changes = this.snapshot();
    this.pending.clear();
    return changes;
  }

  clear(): void {
    this.pending.clear();
  }
}

export const MapChangeBufferResource = CellChangeLogResource;
