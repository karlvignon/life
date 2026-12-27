import { Curve, Vector3 } from "three";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import { rangeOffsets } from "@/shared/content/map/grid";
import { gridShapeOf } from "@/shared/content/map/mapGrid";

/** Directions essayées autour de la zone : assez pour des coins ronds. */
const DIRECTIONS = 96;

/**
 * Contour, au sol, des cases à `range` pas au plus d'une case centrée sur
 * l'origine, tenu à `margin` de leurs centres. Un cercle autour d'une seule
 * case ; au-delà, la forme de la zone aux coins arrondis (un carré ou un
 * hexagone, selon la grille). Un cercle, lui, couvrirait des cases qui n'en
 * sont pas.
 */
export class ZoneContour extends Curve<Vector3> {
  private readonly vertices: ReadonlyArray<Vector3>;

  constructor(display: MapDisplay, range: number, margin: number) {
    super();
    const offsets = rangeOffsets(gridShapeOf(display.kind), range);
    const centers = [{ x: 0, y: 0 }, ...offsets].map((offset) =>
      display.offsetVector(offset),
    );
    this.vertices = Array.from({ length: DIRECTIONS }, (_, rank) => {
      const angle = ((rank + 0.5) / DIRECTIONS) * Math.PI * 2;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      // La case la plus avancée dans cette direction porte le contour.
      let furthest = centers[0]!;
      for (const center of centers) {
        if (center.x * x + center.y * z > furthest.x * x + furthest.y * z) {
          furthest = center;
        }
      }
      return new Vector3(furthest.x + x * margin, 0, furthest.y + z * margin);
    });
  }

  override getPoint(t: number, target = new Vector3()): Vector3 {
    const position = (((t % 1) + 1) % 1) * this.vertices.length;
    const rank = Math.floor(position) % this.vertices.length;
    return target.lerpVectors(
      this.vertices[rank]!,
      this.vertices[(rank + 1) % this.vertices.length]!,
      position - Math.floor(position),
    );
  }
}
