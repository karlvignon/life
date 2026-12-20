import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { GridBounds } from "../Types/Grid.type";

/** Dimensions de la carte en cases, fixées à la création. */
export class GridState implements GridBounds {
  readonly width: number;
  readonly height: number;

  constructor(width: number, height: number) {
    assertGridDimension(width, "width");
    assertGridDimension(height, "height");
    this.width = width;
    this.height = height;
  }

  contains(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }
}

export const GridResource = CellGridResource;

function assertGridDimension(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer`);
  }
}
