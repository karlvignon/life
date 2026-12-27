import { birthShapeForm, type BirthShapeId } from "../birthShapes";
import type { GridKind } from "../map/grid";

/** Texte de règle d'une carte « Birth pattern » pour une forme donnée. */
export function birthCardRulesText(
  shapeId: BirthShapeId,
  familyName: string,
  gridKind: GridKind,
): string {
  const { parentsText } = birthShapeForm(shapeId, gridKind);
  return `Pose ${parentsText} : une fois adultes, ils font naître une cellule ${familyName} sur la case vide.`;
}
