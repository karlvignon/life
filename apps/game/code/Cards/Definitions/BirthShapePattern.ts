import {
  layoutBirthShape,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import type { EssenceDefinition } from "../../Plants/main";
import { GridPattern } from "./GridPattern";

/**
 * Motif d'une carte « Birth pattern » : les parents de la forme de naissance
 * de sa famille. La forme est fixée au lancement de la partie : le motif est
 * résolu une fois, comme celui de toute autre carte.
 */
export function createBirthShapePattern(
  shapeId: BirthShapeId,
  essence: Readonly<EssenceDefinition>,
): GridPattern {
  const { parents, width, height } = layoutBirthShape(shapeId);
  return new GridPattern(
    { width, height, cells: parents.map(({ x, y }) => ({ x, y })) },
    () => essence,
  );
}
