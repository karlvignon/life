import {
  layoutBirthShape,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import type { PatternId } from "../../../../../shared/cards/Card.type";
import type { CellOffset } from "../../../Map/main";
import { Pattern } from "./Pattern.component";

/**
 * Motif d'une carte « Birth pattern » : les parents de la forme de naissance
 * courante, relue à chaque appel pour suivre un changement en cours de partie.
 */
export class BirthShapePattern extends Pattern {
  constructor(
    readonly id: PatternId,
    private readonly currentShape: () => BirthShapeId,
  ) {
    super();
  }

  getCells(): ReadonlyArray<CellOffset> {
    return layoutBirthShape(this.currentShape()).parents;
  }

  override getBounds(): { width: number; height: number } {
    const { width, height } = layoutBirthShape(this.currentShape());
    return { width, height };
  }
}
