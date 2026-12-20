import type { FederatedPointerEvent } from "pixi.js";
import type { MapRenderer } from "../Rendering/Map.renderer";

export interface MapInputCallbacks {
  onCellHover(position: Readonly<{ x: number; y: number }>): void;
  onTileLeave(): void;
}

/** Traduit les événements Pixi en intentions de grille, sans lire ni muter Map. */
export class MapInputSystem {
  private hoveredPosition: Readonly<{ x: number; y: number }> | null = null;

  constructor(
    private readonly view: MapRenderer,
    private readonly callbacks: MapInputCallbacks,
  ) {
    this.view.eventMode = "static";
    this.view.on("pointermove", this.onPointerMove);
    this.view.on("pointerout", this.onPointerOut);
  }

  getHoveredPosition(): Readonly<{ x: number; y: number }> | null {
    return this.hoveredPosition;
  }

  destroy(): void {
    this.view.off("pointermove", this.onPointerMove);
    this.view.off("pointerout", this.onPointerOut);
    this.view.eventMode = "passive";
  }

  private readonly onPointerMove = (event: FederatedPointerEvent): void => {
    const grid = this.view.screenToGrid(event.global.x, event.global.y);
    if (!grid) {
      this.emitLeave();
      return;
    }

    if (
      this.hoveredPosition?.x === grid.x &&
      this.hoveredPosition.y === grid.y
    ) {
      return;
    }

    this.hoveredPosition = Object.freeze({ ...grid });
    this.callbacks.onCellHover(this.hoveredPosition);
  };

  private readonly onPointerOut = (): void => {
    this.emitLeave();
  };

  private emitLeave(): void {
    if (!this.hoveredPosition) {
      return;
    }
    this.hoveredPosition = null;
    this.callbacks.onTileLeave();
  }
}
