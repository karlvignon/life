import { Graphics } from "pixi.js";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { ChunkRenderFlashes } from "./ChunkRenderFlashes";
import { CHUNK_SIZE } from "@/client/code/Map/Utilities/ChunkIndex";

const BORDER_COLOR = 0x00ff88;
const BORDER_WIDTH = 2;

export class ChunkRenderDebugRenderer extends Graphics {
  constructor(private readonly display: MapDisplay) {
    super();
    this.eventMode = "none";
  }

  syncFromModel(
    model: ChunkRenderFlashes,
    gridWidth: number,
    gridHeight: number,
  ): void {
    this.clear();

    for (const marker of model.getMarkers()) {
      const startX = marker.cx * CHUNK_SIZE;
      const startY = marker.cy * CHUNK_SIZE;
      const widthInCells = Math.min(CHUNK_SIZE, gridWidth - startX);
      const heightInCells = Math.min(CHUNK_SIZE, gridHeight - startY);

      if (widthInCells <= 0 || heightInCells <= 0) {
        continue;
      }

      // Le cadre qui contient les cases du bloc.
      const frame = this.display.cellsRect(
        startX,
        startY,
        widthInCells,
        heightInCells,
      );
      this.rect(frame.x, frame.y, frame.width, frame.height).stroke({
        width: BORDER_WIDTH,
        color: BORDER_COLOR,
        alpha: marker.opacity,
      });
    }
  }
}
