import { Container, Graphics } from "pixi.js";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { SeedRangeSnapshot } from "@/client/code/Map/Types/Render.type";

/** Voile blanc posé sur une case à portée : il l'éclaircit légèrement. */
const SEED_RANGE_COLOR = 0xffffff;
const SEED_RANGE_ALPHA = 0.07;

/**
 * Portée de semis de l'équipe du joueur : les cases libres où il peut semer
 * sont un peu plus claires que les autres.
 */
export class SeedRangeRenderer extends Container {
  private readonly tiles = new Graphics();

  constructor(private readonly display: MapDisplay) {
    super();
    this.eventMode = "none";
    this.addChild(this.tiles);
  }

  sync(snapshot: SeedRangeSnapshot): void {
    this.tiles.clear();
    if (snapshot.freeCells.length === 0) return;
    for (const { x, y } of snapshot.freeCells) {
      this.tiles.poly(this.display.cellOutline(x, y));
    }
    // Un seul remplissage pour toutes les cases : elles sont redessinées
    // souvent.
    this.tiles.fill({ color: SEED_RANGE_COLOR, alpha: SEED_RANGE_ALPHA });
  }

  override destroy(): void {
    this.tiles.clear();
    super.destroy({ children: true });
  }
}
