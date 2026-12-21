import type { CellOffset } from "../../../Map/Types/Grid.type";
import type { BehaviorInstance, EssenceDefinition } from "../../../Plants/main";

/**
 * Case d'un motif, avec l'essence de la cellule qui y sera posée et les
 * comportements qu'elle seule porte, en plus de ceux de la carte.
 */
export interface PatternCell extends CellOffset {
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

export const NO_CELL_BEHAVIORS: PatternCell["behaviors"] = Object.freeze([]);

export abstract class Pattern {
  /** Cellules du motif, relatives à (0, 0) — coin haut-gauche. */
  abstract getCells(): ReadonlyArray<PatternCell>;

  getBounds(): { width: number; height: number } {
    const cells = this.getCells();
    let maxX = 0;
    let maxY = 0;

    for (const cell of cells) {
      maxX = Math.max(maxX, cell.x);
      maxY = Math.max(maxY, cell.y);
    }

    return { width: maxX + 1, height: maxY + 1 };
  }
}
