import { Container, Graphics } from "pixi.js";
import type { SporesSnapshot } from "../Types/Spore.type";

/** Rayon du spore, en part du côté d'une case. */
const SPORE_RADIUS_RATIO = 0.18;
const SPORE_ALPHA = 0.85;
const SPORE_HALO_ALPHA = 0.25;
/** Rayon du halo, en part du côté d'une case. */
const SPORE_HALO_RADIUS_RATIO = 0.32;

/**
 * Spores de la carte : un point à la couleur de son équipe au centre de sa
 * case. Une case qui porte un spore est libre : aucune cellule ne le couvre.
 */
export class SporesRenderer extends Container {
  private readonly spores = new Graphics();

  constructor(private readonly cellSize: number) {
    super();
    this.eventMode = "none";
    this.addChild(this.spores);
  }

  sync(snapshot: SporesSnapshot): void {
    this.spores.clear();
    const half = this.cellSize / 2;
    for (const { x, y, color } of snapshot.spores) {
      const centerX = x * this.cellSize + half;
      const centerY = y * this.cellSize + half;
      this.spores
        .circle(centerX, centerY, this.cellSize * SPORE_HALO_RADIUS_RATIO)
        .fill({ color, alpha: SPORE_HALO_ALPHA })
        .circle(centerX, centerY, this.cellSize * SPORE_RADIUS_RATIO)
        .fill({ color, alpha: SPORE_ALPHA });
    }
  }

  override destroy(): void {
    this.spores.clear();
    super.destroy({ children: true });
  }
}
