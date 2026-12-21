import {
  layoutBirthShape,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import type { EssenceDefinition } from "../../../Plants/main";
import {
  NO_CELL_BEHAVIORS,
  Pattern,
  type PatternCell,
} from "./Pattern.component";

/**
 * Motif d'une carte « Birth pattern » : les parents de la forme de naissance
 * courante, relue à chaque appel pour suivre un changement en cours de partie.
 */
export class BirthShapePattern extends Pattern {
  private cellsShape: BirthShapeId | null = null;
  private cells: ReadonlyArray<PatternCell> = [];

  constructor(
    private readonly currentShape: () => BirthShapeId,
    private readonly essence: Readonly<EssenceDefinition>,
  ) {
    super();
  }

  getCells(): ReadonlyArray<PatternCell> {
    const shapeId = this.currentShape();
    if (shapeId !== this.cellsShape) {
      this.cells = Object.freeze(
        layoutBirthShape(shapeId).parents.map(({ x, y }) =>
          Object.freeze({
            x,
            y,
            essence: this.essence,
            behaviors: NO_CELL_BEHAVIORS,
          }),
        ),
      );
      this.cellsShape = shapeId;
    }
    return this.cells;
  }

  override getBounds(): { width: number; height: number } {
    const { width, height } = layoutBirthShape(this.currentShape());
    return { width, height };
  }
}
