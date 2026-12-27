import type { CellOffset } from "../map/grid";
import type { BehaviorInstance } from "../behaviors";
import type { EssenceDefinition } from "../essenceDefinitions";

/**
 * Case d'un motif, avec l'essence de la cellule qui y sera posée et les
 * comportements qu'elle seule porte, en plus de ceux de la carte.
 */
export interface PatternCell extends CellOffset {
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

export const NO_CELL_BEHAVIORS: PatternCell["behaviors"] = Object.freeze([]);
