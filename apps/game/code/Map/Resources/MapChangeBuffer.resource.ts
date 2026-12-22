import type {
  CellChangeLog,
  CellVisualChange,
} from "../../Core/Contracts/Cell.contract";

/** Flux de deltas compact ; une cellule modifiée plusieurs fois ne garde que son état final. */
export class MapChangeBuffer implements CellChangeLog {
  private readonly pending = new Map<string, CellVisualChange>();

  get size(): number {
    return this.pending.size;
  }

  push(change: CellVisualChange): void {
    this.pending.set(`${change.x},${change.y}`, Object.freeze({ ...change }));
  }

  snapshot(): ReadonlyArray<CellVisualChange> {
    return Object.freeze([...this.pending.values()]);
  }

  drain(): ReadonlyArray<CellVisualChange> {
    const changes = this.snapshot();
    this.pending.clear();
    return changes;
  }

  clear(): void {
    this.pending.clear();
  }
}
