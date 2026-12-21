import { defineResource } from "../../Core/ECS/ComponentType";
import type { LivingCellData } from "../Types/LivingCell.type";

export type PlacementTemplate = Omit<LivingCellData, "x" | "y" | "lifeId">;

/**
 * Case visée par une pose. Ses champs facultatifs remplacent, pour elle seule,
 * ceux du gabarit : un même motif peut ainsi mêler plusieurs essences.
 */
export interface PlacementCell extends Partial<
  Pick<
    PlacementTemplate,
    "essenceId" | "life" | "maximumLife" | "reproductionPoints"
  >
> {
  readonly x: number;
  readonly y: number;
  /**
   * Comportements de cette seule case. Ils s'ajoutent à ceux du gabarit et
   * remplacent celui de même identifiant.
   */
  readonly behaviors?: PlacementTemplate["behaviors"];
}

/** Données complètes de la cellule à poser sur une case. */
export function resolvePlacementCell(
  template: PlacementTemplate,
  cell: PlacementCell,
): LivingCellData {
  return {
    ...template,
    x: cell.x,
    y: cell.y,
    essenceId: cell.essenceId ?? template.essenceId,
    life: cell.life ?? template.life,
    maximumLife: cell.maximumLife ?? template.maximumLife,
    reproductionPoints: cell.reproductionPoints ?? template.reproductionPoints,
    ...(cell.behaviors?.length && {
      behaviors: mergeBehaviors(template, cell.behaviors),
    }),
  };
}

function mergeBehaviors(
  template: PlacementTemplate,
  cellBehaviors: NonNullable<PlacementTemplate["behaviors"]>,
): NonNullable<PlacementTemplate["behaviors"]> {
  const overridden = new Set(cellBehaviors.map(({ behaviorId }) => behaviorId));
  // Un gabarit décrit par simples identifiants garde les siens : sans budget
  // d'héritage, comme createBehaviorSetFromIds.
  const inherited =
    template.behaviors ??
    (template.behaviorIds ?? []).map((behaviorId) => ({
      behaviorId,
      inheritanceRemaining: 0,
    }));
  return [
    ...inherited.filter(({ behaviorId }) => !overridden.has(behaviorId)),
    ...cellBehaviors,
  ];
}

export type MapCommand =
  | { readonly kind: "spawn-cell"; readonly cell: LivingCellData }
  | { readonly kind: "despawn-cell"; readonly x: number; readonly y: number }
  | {
      readonly kind: "place-cells";
      readonly cells: ReadonlyArray<PlacementCell>;
      readonly template: PlacementTemplate;
      /**
       * "seeding" applique les règles d'une pose de joueur (portée de semis ou
       * semis à l'aveugle) ; "free" ne vérifie que la géométrie.
       */
      readonly rules?: "free" | "seeding";
      /** Stamina débitée au joueur du template si la pose est acceptée. */
      readonly staminaCost?: number;
    }
  | { readonly kind: "clear-map" };

export interface QueuedMapCommand {
  readonly id: number;
  readonly command: MapCommand;
}

export interface MapCommandResult {
  readonly accepted: boolean;
  readonly reason?: string;
}

/** Nombre de résultats conservés pour consultation par les émetteurs. */
const MAX_RETAINED_RESULTS = 64;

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
    if (this.results.size > MAX_RETAINED_RESULTS) {
      const oldest = this.results.keys().next().value;
      if (oldest !== undefined) this.results.delete(oldest);
    }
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
