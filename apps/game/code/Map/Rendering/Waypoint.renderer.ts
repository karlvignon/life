import { Container, Graphics } from "pixi.js";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { WaypointVisualState } from "@/client/code/Map/Types/Waypoint.type";

/** Retrait du contour, en part de la taille d'une case (`MapDisplay.cellSize`). */
const OUTLINE_INSET_RATIO = 0.08;
/** Épaisseur des traits, en part de la taille d'une case. */
const STROKE_RATIO = 0.08;
/** Rayon de l'anneau de la cible, en part de la taille d'une case. */
const RING_RADIUS_RATIO = 0.26;
/** Rayon du point central, en part de la taille d'une case. */
const DOT_RADIUS_RATIO = 0.09;
/** Ce qui détache le marqueur d'une cellule de la même couleur que lui. */
const CONTRAST_COLOR = 0xffffff;
const CONTRAST_ALPHA = 0.9;

/**
 * Waypoint du joueur : une cible sur la case qu'il vise, à la couleur de son
 * équipe. La case reste lisible dessous : le marqueur n'en couvre pas le
 * centre, et une cellule peut s'y trouver.
 */
export class WaypointRenderer extends Container {
  private readonly marker = new Graphics();

  constructor(private readonly display: MapDisplay) {
    super();
    this.eventMode = "none";
    this.addChild(this.marker);
  }

  sync(waypoint: Readonly<WaypointVisualState> | null): void {
    this.marker.clear();
    if (!waypoint) return;
    const { cellSize } = this.display;
    const { x, y, color } = waypoint;
    const center = this.display.cellCenter(x, y);
    const width = cellSize * STROKE_RATIO;
    this.marker
      .poly(this.display.cellOutline(x, y, cellSize * OUTLINE_INSET_RATIO))
      .stroke({ color, width })
      .circle(center.x, center.y, cellSize * RING_RADIUS_RATIO)
      .stroke({ color: CONTRAST_COLOR, alpha: CONTRAST_ALPHA, width })
      .circle(center.x, center.y, cellSize * DOT_RADIUS_RATIO)
      .fill({ color: CONTRAST_COLOR, alpha: CONTRAST_ALPHA });
  }

  override destroy(): void {
    this.marker.clear();
    super.destroy({ children: true });
  }
}
