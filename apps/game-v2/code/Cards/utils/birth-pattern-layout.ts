import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import {
  offsetsExtent,
  type DisplayRect,
} from "@/client/code/Core/Display/MapDisplay";
import type { BirthShapeLayout } from "@/shared/content/birthShapes";
import type { GridKind } from "@/shared/content/map/grid";
import { toSvgPoints } from "./svg-points";

/** Retrait de chaque bord d'une case : large, le dessin est minuscule. */
const CELL_INSET = 0.1;

/** Une forme de naissance prête à dessiner dans un SVG (unité : une case). */
export interface BirthPatternShape {
  /** Cadre ajusté aux cases dessinées. */
  readonly viewBox: DisplayRect;
  /** Contour de chaque parent, puis de la case où naît la cellule. */
  readonly parents: ReadonlyArray<string>;
  readonly birth: string;
}

export function layoutBirthPattern(
  { parents, birth }: BirthShapeLayout,
  gridKind: GridKind,
): BirthPatternShape {
  const display = createMapDisplay(gridKind, 1);
  const outline = (offset: BirthShapeLayout["birth"]) => {
    const center = display.offsetVector(offset);
    return toSvgPoints(display.outline(center.x, center.y, CELL_INSET));
  };
  return {
    viewBox: offsetsExtent(display, [...parents, birth]),
    parents: parents.map(outline),
    birth: outline(birth),
  };
}
