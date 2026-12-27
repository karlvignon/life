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

/**
 * À écrire dans le texte de règle d'une carte pour y dire comment naît sa
 * famille : la carte y lit la forme de la partie en cours.
 */
export const BIRTH_RULES_TOKEN = "{birth}";

/** Remplace `BIRTH_RULES_TOKEN` ; sans forme, il n'y a rien à en dire. */
export function withBirthRules(
  text: string,
  shapeId: BirthShapeId | undefined,
  gridKind: GridKind,
): string {
  if (!text.includes(BIRTH_RULES_TOKEN)) return text;
  const parents = shapeId ? birthShapeForm(shapeId, gridKind).parentsText : "";
  const rules = parents
    ? `${parents[0]!.toUpperCase()}${parents.slice(1)} font naître une cellule au centre.`
    : "";
  return text.replace(BIRTH_RULES_TOKEN, rules).trim();
}
