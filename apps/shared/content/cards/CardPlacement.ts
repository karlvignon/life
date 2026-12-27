import type { BehaviorInstance } from "../behaviors";
import type { EssenceDefinition } from "../essenceDefinitions";
import type { CellOffset, MapGrid } from "../map/grid";
import type { Card, CardGraft } from "./Card";

/**
 * Case de la grille visée, avec l'essence de la cellule à y poser et les
 * comportements qu'elle seule porte, en plus de ceux de la carte.
 */
export interface PlacementPreviewCell extends CellOffset {
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

/**
 * Ce qu'une carte poserait sur une case visée.
 * L'aperçu affiché et la pose validée partent de cette même projection : ce
 * qui est montré est ce qui sera posé.
 */
export interface PlacementPreview {
  /** Case visée : coin haut-gauche du motif. */
  readonly origin: CellOffset;
  /** Emprise du motif. */
  readonly bounds: Readonly<{ width: number; height: number }>;
  readonly cells: ReadonlyArray<PlacementPreviewCell>;
  /** Comportements de la carte, portés par chaque cellule posée. */
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  /**
   * Carte behavior : le pouvoir que recevraient les cellules visées.
   * Rien n'est posé. Null pour une carte qui pose ses cellules.
   */
  readonly graft: CardGraft | null;
  /**
   * Distance de la case visée jusqu'où ce pouvoir est donné ; 0 : elle seule.
   */
  readonly graftRange: number;
}

/** Motif de la carte, posé tel quel sur la case visée de la grille. */
export function projectCard(
  grid: MapGrid,
  card: Card,
  origin: CellOffset,
): PlacementPreview {
  return {
    origin: { x: origin.x, y: origin.y },
    bounds: card.pattern.getBounds(),
    cells: card.pattern.getCells().map((cell) => {
      const { x, y } = grid.translate(origin, cell);
      return { x, y, essence: cell.essence, behaviors: cell.behaviors };
    }),
    behaviors: card.behaviors,
    graft: card.graft,
    graftRange: card.graft ? card.graftRange : 0,
  };
}
