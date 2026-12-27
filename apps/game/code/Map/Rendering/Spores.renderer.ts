import { Container, Graphics } from "pixi.js";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { SporesSnapshot } from "@/client/code/Map/Types/Spore.type";

/** Rayon du spore, en part de la taille d'une case (`MapDisplay.cellSize`). */
const SPORE_RADIUS_RATIO = 0.18;
const SPORE_ALPHA = 0.85;
const SPORE_HALO_ALPHA = 0.25;
/** Rayon du halo, en part de la taille d'une case. */
const SPORE_HALO_RADIUS_RATIO = 0.32;

/**
 * Spores de la carte : un point à la couleur de son équipe au centre de sa
 * case. Une case qui porte un spore est libre : aucune cellule ne le couvre.
 */
export class SporesRenderer extends Container {
  private readonly spores = new Graphics();

  constructor(private readonly display: MapDisplay) {
    super();
    this.eventMode = "none";
    this.addChild(this.spores);
  }

  sync(snapshot: SporesSnapshot): void {
    this.spores.clear();
    const { cellSize } = this.display;
    for (const { x, y, color } of snapshot.spores) {
      const center = this.display.cellCenter(x, y);
      this.spores
        .circle(center.x, center.y, cellSize * SPORE_HALO_RADIUS_RATIO)
        .fill({ color, alpha: SPORE_HALO_ALPHA })
        .circle(center.x, center.y, cellSize * SPORE_RADIUS_RATIO)
        .fill({ color, alpha: SPORE_ALPHA });
    }
  }

  override destroy(): void {
    this.spores.clear();
    super.destroy({ children: true });
  }
}
