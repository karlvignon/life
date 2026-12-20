import { defineResource } from "../../Core/ECS/ComponentType";
import type { LivingCellData } from "../Types/LivingCell.type";

export type MapCommand =
  | { readonly kind: "spawn-cell"; readonly cell: LivingCellData }
  | { readonly kind: "despawn-cell"; readonly x: number; readonly y: number }
  | {
      readonly kind: "place-cells";
      readonly cells: ReadonlyArray<{ readonly x: number; readonly y: number }>;
      readonly template: Omit<LivingCellData, "x" | "y" | "lifeId">;
    }
  | { readonly kind: "clear-map" }
  | {
      readonly kind: "resize-grid";
      readonly width: number;
      readonly height: number;
    };

export interface QueuedMapCommand {
  readonly id: number;
  readonly command: MapCommand;
}

export interface MapCommandResult {
  readonly accepted: boolean;
  readonly reason?: string;
}

export class MapCommandQueue {
  private nextId = 0;
  private pending: QueuedMapCommand[] = [];
  private readonly results = new Map<number, MapCommandResult>();

  enqueue(command: MapCommand): number {
    const id = ++this.nextId;
    this.pending.push({ id, command });
    return id;
  }

  take(kind: MapCommand["kind"]): ReadonlyArray<QueuedMapCommand> {
    const selected = this.pending.filter(
      ({ command }) => command.kind === kind,
    );
    this.pending = this.pending.filter(({ command }) => command.kind !== kind);
    return selected;
  }

  resolve(id: number, result: MapCommandResult): void {
    this.results.set(id, Object.freeze({ ...result }));
  }

  getResult(id: number): MapCommandResult | undefined {
    return this.results.get(id);
  }

  clearResult(id: number): boolean {
    return this.results.delete(id);
  }
}

export const MapCommandQueueResource =
  defineResource<MapCommandQueue>("map.command-queue");
