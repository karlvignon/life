import { layoutBirthShape, type BirthShapeId } from "../birthShapes";
import type { GridKind } from "../map/grid";
import type { EssenceDefinition } from "../essenceDefinitions";
import { GridPattern } from "./GridPattern";

/**
 * Motif d'une carte « Birth pattern » : les parents de la forme de naissance
 * de sa famille, telle qu'elle se dessine sur le type de grille de la partie.
 * La forme est fixée au lancement de la partie : le motif est résolu une
 * fois, comme celui de toute autre carte.
 */
export function createBirthShapePattern(
  shapeId: BirthShapeId,
  essence: Readonly<EssenceDefinition>,
  gridKind: GridKind,
): GridPattern {
  const { parents, width, height } = layoutBirthShape(shapeId, gridKind);
  return new GridPattern(
    { width, height, cells: parents.map(({ x, y }) => ({ x, y })) },
    () => essence,
  );
}
