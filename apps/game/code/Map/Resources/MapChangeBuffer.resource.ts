import type { EssenceId } from "../../../../shared/contracts/Essence";
import { defineResource } from "../../Core/ECS/ComponentType";

export interface MapCellChange {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  readonly essenceId: EssenceId | null;
}

/** Flux de deltas compact ; une cellule modifiée plusieurs fois ne garde que son état final. */
export class MapChangeBuffer {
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

export const MapChangeBufferResource =
  defineResource<MapChangeBuffer>("map.change-buffer");
