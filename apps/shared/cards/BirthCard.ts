import { BIRTH_SHAPES, type BirthShapeId } from "../contracts/BirthShape";

/** Texte de règle d'une carte « Birth pattern » pour une forme donnée. */
export function birthCardRulesText(
  shapeId: BirthShapeId,
  familyName: string,
): string {
  const { parentsText } = BIRTH_SHAPES[shapeId];
  return `Pose ${parentsText} : une nouvelle cellule ${familyName} peut naître sur la case vide au prochain cycle.`;
}
