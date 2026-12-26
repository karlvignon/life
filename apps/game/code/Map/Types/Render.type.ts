export const DEAD_CELL_COLOR = 0x1a1a2e;
export const DEAD_CELL_BORDER_COLOR = 0x2a2a3e;

/** État visuel d'une cellule : aucune référence au monde ECS côté rendu. */
export interface CellVisualState {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  readonly fillColor: number;
  /**
   * Couleur du carré central d'une cellule adverse, celle de son essence ;
   * null pour une cellule d'une seule couleur.
   */
  readonly coreColor: number | null;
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

export interface SeedRangeSnapshot {
  /** Cases à portée, sans cellule. */
  readonly freeCells: ReadonlyArray<SeedRangeCellVisualState>;
}

export interface MapRenderDelta {
  readonly revision: number;
  readonly changedCells: ReadonlyArray<CellVisualState>;
}

export type MapRenderUpdate =
  | { kind: "full"; snapshot: MapRenderSnapshot }
  | { kind: "delta"; delta: MapRenderDelta };
