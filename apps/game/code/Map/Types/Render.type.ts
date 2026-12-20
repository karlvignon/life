export const DEAD_CELL_COLOR = 0x1a1a2e;
export const DEAD_CELL_BORDER_COLOR = 0x2a2a3e;

/** État visuel d'une cellule : aucune référence au monde ECS côté rendu. */
export interface CellVisualState {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  readonly fillColor: number;
  /** Vie restante rapportée à la vie maximale, entre 0 et 1. */
  readonly lifeRatio: number;
  /** Part de la taille adulte atteinte, dans ]0, 1] ; 1 pour une adulte. */
  readonly growthRatio: number;
}

export interface MapRenderSnapshot {
  readonly revision: number;
  readonly gridWidth: number;
  readonly gridHeight: number;
  readonly cellSize: number;
  readonly livingCells: ReadonlyArray<CellVisualState>;
}

export interface ReproductibilityCellVisualState {
  readonly x: number;
  readonly y: number;
  readonly score: number;
}

export interface ReproductibilityMapSnapshot {
  readonly livingCells: ReadonlyArray<ReproductibilityCellVisualState>;
}

export interface SeedRangeCellVisualState {
  readonly x: number;
  readonly y: number;
}

export interface SeedRangeMapSnapshot {
  readonly coveredCells: ReadonlyArray<SeedRangeCellVisualState>;
}

export interface MapRenderDelta {
  readonly revision: number;
  readonly changedCells: ReadonlyArray<CellVisualState>;
}

export type MapRenderUpdate =
  | { kind: "full"; snapshot: MapRenderSnapshot }
  | { kind: "delta"; delta: MapRenderDelta };

export function livingCellVisualState(
  x: number,
  y: number,
  fillColor: number,
  lifeRatio = 1,
  growthRatio = 1,
): CellVisualState {
  return { x, y, alive: true, fillColor, lifeRatio, growthRatio };
}

export function deadCellVisualState(x: number, y: number): CellVisualState {
  return {
    x,
    y,
    alive: false,
    fillColor: DEAD_CELL_COLOR,
    lifeRatio: 0,
    growthRatio: 1,
  };
}

/** Part de vie restante d'une cellule, bornée à [0, 1]. */
export function lifeRatioOf(life: number, maximumLife: number): number {
  if (!(maximumLife > 0) || !(life > 0)) return 0;
  return Math.min(1, life / maximumLife);
}

export function mergeRenderDeltas(
  previous: MapRenderDelta | null,
  next: MapRenderDelta,
): MapRenderDelta {
  if (!previous || previous.changedCells.length === 0) {
    return next;
  }

  const merged = new Map<string, CellVisualState>();

  for (const cell of previous.changedCells) {
    merged.set(`${cell.x},${cell.y}`, cell);
  }

  for (const cell of next.changedCells) {
    merged.set(`${cell.x},${cell.y}`, cell);
  }

  return {
    revision: next.revision,
    changedCells: [...merged.values()],
  };
}
