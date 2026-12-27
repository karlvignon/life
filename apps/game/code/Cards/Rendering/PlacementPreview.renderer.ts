import { Container, Graphics } from "pixi.js";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import { PREVIEW_OPACITY } from "@/client/code/Cards/Types/CardUi.type";

export class PlacementPreviewRenderer extends Container {
  private readonly cellLayer = new Container();
  private readonly cellGraphics: Graphics[] = [];

  constructor() {
    super();
    this.eventMode = "none";
    this.cellLayer.alpha = PREVIEW_OPACITY;
    this.addChild(this.cellLayer);
  }

  /** `display` est l'affichage de la carte (`MapViewport.display`). */
  syncPreview(preview: PlacementPreview | null, display: MapDisplay): void {
    if (!preview) {
      this.visible = false;
      return;
    }

    this.visible = true;
    const worldCells = preview.cells;
    if (this.cellGraphics.length !== worldCells.length) {
      this.rebuildGraphics(worldCells.length);
    }

    for (let i = 0; i < worldCells.length; i++) {
      const { x, y, essence } = worldCells[i];
      const graphic = this.cellGraphics[i];
      const center = display.cellCenter(x, y);
      graphic.clear();
      graphic.poly(display.outline(0, 0)).fill(essence.color);
      graphic.position.set(center.x, center.y);
    }
  }

  private rebuildGraphics(count: number): void {
    this.clearGraphics();

    for (let i = 0; i < count; i++) {
      const graphic = new Graphics();
      this.cellLayer.addChild(graphic);
      this.cellGraphics.push(graphic);
    }
  }

  private clearGraphics(): void {
    for (const graphic of this.cellGraphics) {
      this.cellLayer.removeChild(graphic);
      graphic.destroy();
    }

    this.cellGraphics.length = 0;
  }

  destroy(): void {
    this.clearGraphics();
    super.destroy({ children: true });
  }
}
