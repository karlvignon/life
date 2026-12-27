import type { BehaviorInstance } from "../behaviors";
import type { EssenceDefinition } from "../essenceDefinitions";
import { rotatePattern, type CellOffset, type MapGrid } from "../map/grid";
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
 * Ce qu'une carte poserait sur une case visée, dans une orientation donnée.
 * L'aperçu affiché et la pose validée partent de cette même projection : ce
 * qui est montré est ce qui sera posé.
 */
export interface PlacementPreview {
  /** Case visée : coin haut-gauche du motif orienté. */
  readonly origin: CellOffset;
  /** Une des orientations de la grille (`MapGrid.rotations`), en degrés. */
  readonly rotation: number;
  /** Emprise du motif, rotation appliquée. */
  readonly bounds: Readonly<{ width: number; height: number }>;
  readonly cells: ReadonlyArray<PlacementPreviewCell>;
  /** Comportements de la carte, portés par chaque cellule posée. */
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  /**
   * Carte behavior : le pouvoir que recevrait la cellule de la case visée.
   * Rien n'est posé. Null pour une carte qui pose ses cellules.
   */
  readonly graft: CardGraft | null;
}

/** Motif de la carte, orienté puis posé sur la case visée de la grille. */
export function projectCard(
  grid: MapGrid,
  card: Card,
  origin: CellOffset,
  rotation: number,
): PlacementPreview {
  const turned = rotatePattern(grid, card.pattern.getBounds(), rotation);
  return {
    origin: { x: origin.x, y: origin.y },
    rotation,
    bounds: turned.bounds,
    cells: card.pattern.getCells().map((cell) => {
      const { x, y } = grid.translate(origin, turned.rotate(cell));
      return { x, y, essence: cell.essence, behaviors: cell.behaviors };
    }),
    behaviors: card.behaviors,
    graft: card.graft,
  };
}
