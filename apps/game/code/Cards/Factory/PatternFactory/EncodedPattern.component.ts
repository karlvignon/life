import type { PatternId } from "../../../../../shared/cards/Card.type";
import type { CellOffset } from "../../../Map/main";
import { Pattern } from "./Pattern.component";
import type { ParsedPatternEncoding } from "./PatternEncoding.component";

/** Pattern générique construit depuis une définition encodée et validée. */
export class EncodedPattern extends Pattern {
  constructor(
    readonly id: PatternId,
    private readonly definition: ParsedPatternEncoding,
  ) {
    super();
  }

  getCells(): ReadonlyArray<CellOffset> {
    return this.definition.cells;
  }

  override getBounds(): { width: number; height: number } {
    return {
      width: this.definition.width,
      height: this.definition.height,
    };
  }
}
