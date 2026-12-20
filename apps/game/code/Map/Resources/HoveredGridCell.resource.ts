import { defineResource } from "../../Core/ECS/ComponentType";

export interface HoveredGridCellState {
  position: Readonly<{ x: number; y: number }> | null;
}

export const HoveredGridCellResource = defineResource<HoveredGridCellState>(
  "map.hovered-grid-cell",
);
