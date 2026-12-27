import { Container, Graphics } from "pixi.js";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import { PREVIEW_OPACITY } from "@/client/code/Cards/Types/CardUi.type";

const DIRECTION_ARROW_COLOR = 0xffffff;
const DIRECTION_ARROW_OPACITY = 0.72;

export class PlacementPreviewRenderer extends Container {
  private readonly cellLayer = new Container();
  private readonly directionArrow = new Graphics();
  private readonly cellGraphics: Graphics[] = [];

  constructor() {
    super();
    this.eventMode = "none";
    this.cellLayer.alpha = PREVIEW_OPACITY;
    this.directionArrow.alpha = DIRECTION_ARROW_OPACITY;
    this.addChild(this.cellLayer, this.directionArrow);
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

    this.drawDirectionArrow(preview, display);
  }

  private rebuildGraphics(count: number): void {
    this.clearGraphics();

    for (let i = 0; i < count; i++) {
      const graphic = new Graphics();
      this.cellLayer.addChild(graphic);
      this.cellGraphics.push(graphic);
    }
  }

  private drawDirectionArrow(
    { origin, bounds, rotation }: PlacementPreview,
    display: MapDisplay,
  ): void {
    const { cellSize } = display;
    const length = Math.max(8, cellSize * 1.25);
    const headSize = Math.max(3, Math.min(cellSize * 0.45, length * 0.42));
    const strokeWidth = Math.max(1.5, Math.min(3, cellSize * 0.12));
    // Milieu de l'emprise du motif : à mi-chemin, dans le repère de la
    // grille, entre la case visée et le coin opposé.
    const start = display.cellCenter(origin.x, origin.y);
    const toMiddle = display.offsetVector({
      x: (bounds.width - 1) / 2,
      y: (bounds.height - 1) / 2,
    });
    const centerX = start.x + toMiddle.x;
    const centerY = start.y + toMiddle.y;
    // La flèche pointe vers la case « devant » les cellules posées.
    const { x: dx, y: dy } = display.forwardVector(rotation);
    const startX = centerX - (dx * length) / 2;
    const startY = centerY - (dy * length) / 2;
    const tipX = centerX + (dx * length) / 2;
    const tipY = centerY + (dy * length) / 2;
    const perpendicularX = -dy;
    const perpendicularY = dx;
    const headBaseX = tipX - dx * headSize;
    const headBaseY = tipY - dy * headSize;

    this.directionArrow.clear();
    this.directionArrow
      .moveTo(startX, startY)
      .lineTo(tipX, tipY)
      .moveTo(tipX, tipY)
      .lineTo(
        headBaseX + perpendicularX * headSize * 0.65,
        headBaseY + perpendicularY * headSize * 0.65,
      )
      .moveTo(tipX, tipY)
      .lineTo(
        headBaseX - perpendicularX * headSize * 0.65,
        headBaseY - perpendicularY * headSize * 0.65,
      )
      .stroke({
        width: strokeWidth,
        color: DIRECTION_ARROW_COLOR,
        cap: "round",
        join: "round",
      });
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
