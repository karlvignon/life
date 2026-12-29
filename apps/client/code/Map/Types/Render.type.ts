import type { BehaviorDisplay } from "@/shared/content/behaviorDisplay";

export const DEAD_CELL_COLOR = 0x1a1a2e;
export const DEAD_CELL_BORDER_COLOR = 0x2a2a3e;

/**
 * Ce qu'est une cellule pour qui la dessine : une plante, ou l'une des
 * fixtures que la partie pose elle-même (`apps/shared/content/fixtures.ts`).
 */
export type CellVisualKind = "plant" | "spawn" | "sacred-tree";

/** État visuel d'une cellule : aucune référence au monde ECS côté rendu. */
export interface CellVisualState {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  /**
   * Couleur d'une cellule dessinée d'une seule teinte : celle de son essence
   * ou de son équipe, selon le joueur sélectionné et le réglage `teamColors`.
   */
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
  /** Celle qu'elle aura au cycle suivant : de quoi animer sa pousse. */
  readonly nextGrowthRatio: number;
  readonly kind: CellVisualKind;
  /** Couleur de son essence : sa famille de plantes. */
  readonly essenceColor: number;
  /**
   * Famille de son essence : de quoi lui donner une forme. `null` pour une
   * cellule dont on ne sait pas la famille, ou morte.
   */
  readonly familyId: string | null;
  /** Couleur de son équipe ; `null` pour une cellule à personne. */
  readonly teamColor: number | null;
  /** Ce que montrent les comportements qu'elle porte, dans leur ordre. */
  readonly behaviorDisplays: ReadonlyArray<BehaviorDisplay>;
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
  /** Cases à portée qui portent une cellule : on n'y sème pas. */
  readonly occupiedCells: ReadonlyArray<SeedRangeCellVisualState>;
}

export interface MapRenderDelta {
  readonly revision: number;
  readonly changedCells: ReadonlyArray<CellVisualState>;
}

export type MapRenderUpdate =
  | { kind: "full"; snapshot: MapRenderSnapshot }
  | { kind: "delta"; delta: MapRenderDelta };
