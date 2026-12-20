import { BIRTH_SHAPES, type BirthShapeId } from "../contracts/BirthShape";

/** Texte de règle d'une carte « Birth pattern » pour une forme donnée. */
export function birthCardRulesText(
  shapeId: BirthShapeId,
  familyName: string,
): string {
  const { parentsText } = BIRTH_SHAPES[shapeId];
  return `Pose ${parentsText} : une fois adultes, ils font naître une cellule ${familyName} sur la case vide.`;
}
