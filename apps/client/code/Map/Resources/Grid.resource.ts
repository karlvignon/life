import type { GridKind } from "@/shared/content/map/grid";
import { createMapGrid, DEFAULT_GRID_KIND } from "@/shared/content/map/mapGrid";
import type { CellGridAccess } from "../../Core/Contracts/Cell.contract";
import { isInBounds } from "../Types/Grid.type";

/** Dimensions de la carte en cases, et forme des cases, fixées à la création. */
export class GridState implements CellGridAccess {
  readonly width: number;
  readonly height: number;
  /**
   * La grille de la partie : c'est elle qui sait ce que sont une voisine, une
   * distance et une rotation. L'affichage (`MapDisplay`) suit sa forme
   * (`geometry.kind`).
   */
  readonly geometry: CellGridAccess["geometry"];

  constructor(
    width: number,
    height: number,
    kind: GridKind = DEFAULT_GRID_KIND,
  ) {
    assertGridDimension(width, "width");
    assertGridDimension(height, "height");
    this.width = width;
    this.height = height;
    this.geometry = createMapGrid(kind, { width, height });
  }

  contains(x: number, y: number): boolean {
    return isInBounds(x, y, this);
  }
}

function assertGridDimension(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer`);
  }
}
