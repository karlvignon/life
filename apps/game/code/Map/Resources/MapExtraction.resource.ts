import { defineResource } from "../../Core/ECS/ComponentType";
import type { LivingCellSnapshot } from "../Types/LivingCell.type";

export interface MapExtractionFrame {
  readonly revision: number;
  readonly gridWidth: number;
  readonly gridHeight: number;
  readonly livingCells: ReadonlyArray<Readonly<LivingCellSnapshot>>;
}

export interface MapExtractionState {
  frame: Readonly<MapExtractionFrame>;
}

export function emptyMapExtraction(
  width: number,
  height: number,
): MapExtractionState {
  return {
    frame: Object.freeze({
      revision: 0,
      gridWidth: width,
      gridHeight: height,
      livingCells: Object.freeze([]),
    }),
  };
}

export const MapExtractionResource = defineResource<MapExtractionState>(
  "map.render-extraction",
);
