import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { GridBounds } from "../Types/Grid.type";

export class GridState implements GridBounds {
  private _width: number;
  private _height: number;

  constructor(width: number, height: number) {
    assertGridDimension(width, "width");
    assertGridDimension(height, "height");
    this._width = width;
    this._height = height;
  }

  get width(): number {
    return this._width;
  }

  get height(): number {
    return this._height;
  }

  contains(x: number, y: number): boolean {
    return x >= 0 && x < this._width && y >= 0 && y < this._height;
  }

  resize(width: number, height: number): void {
    assertGridDimension(width, "width");
    assertGridDimension(height, "height");
    this._width = width;
    this._height = height;
  }
}

export const GridResource = CellGridResource;

function assertGridDimension(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer`);
  }
}
