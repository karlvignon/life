import { ExtrudeGeometry, Shape, type BufferGeometry } from "three";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import { SLAB_GAP, SLAB_THICKNESS } from "./CellShape";

/**
 * La dalle d'une case, centrée sur l'origine : un prisme qui a la forme de la
 * case (`MapDisplay.outline`), le dessus à la hauteur 0. Aucune autre
 * géométrie de case n'est écrite : carrée ou hexagonale, elle vient de là.
 *
 * Le sol est le repère de `MapDisplay` : son `x` est le `x` de la scène, son
 * `y` en est le `z`.
 */
export function createSlabGeometry(display: MapDisplay): BufferGeometry {
  const outline = display.outline(0, 0, display.cellSize * SLAB_GAP);
  const shape = new Shape();
  shape.moveTo(outline[0]!, outline[1]!);
  for (let index = 2; index + 1 < outline.length; index += 2) {
    shape.lineTo(outline[index]!, outline[index + 1]!);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: display.cellSize * SLAB_THICKNESS,
    bevelEnabled: false,
  });
  // Le contour est dessiné à plat et extrudé vers l'avant : on le couche,
  // pour qu'il s'étende sur le sol et s'enfonce sous la hauteur 0.
  geometry.rotateX(Math.PI / 2);
  return geometry;
}
