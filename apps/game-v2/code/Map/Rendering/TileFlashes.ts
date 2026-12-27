export const TILE_FLASH_DURATION_MS = 300;

/** Une case qui clignote, et ce qu'il reste de son éclat, entre 0 et 1. */
export interface TileFlash {
  readonly index: number;
  readonly opacity: number;
}

/**
 * Les cases que le rendu vient de réécrire, le temps d'un éclat qui s'éteint.
 * Du temps seul : la scène applique l'éclat rendu par `advance`.
 */
export class TileFlashes {
  private readonly remainingMs = new Map<number, number>();

  constructor(private readonly durationMs = TILE_FLASH_DURATION_MS) {}

  get size(): number {
    return this.remainingMs.size;
  }

  /** Rallume ces cases : leur éclat repart du début. */
  flash(indices: ReadonlyArray<number>): void {
    for (const index of indices) this.remainingMs.set(index, this.durationMs);
  }

  /**
   * Fait passer le temps. Rend l'éclat de chaque case qui clignotait : 0
   * pour celles qui viennent de s'éteindre, nommées une dernière fois.
   */
  advance(elapsedMs: number): ReadonlyArray<TileFlash> {
    const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
    const flashes: TileFlash[] = [];
    for (const [index, remaining] of this.remainingMs) {
      const left = remaining - elapsed;
      if (left <= 0) {
        this.remainingMs.delete(index);
        flashes.push({ index, opacity: 0 });
      } else {
        this.remainingMs.set(index, left);
        flashes.push({ index, opacity: left / this.durationMs });
      }
    }
    return flashes;
  }

  /** Éteint tout ; rend les cases qui clignotaient encore. */
  clear(): ReadonlyArray<number> {
    const indices = [...this.remainingMs.keys()];
    this.remainingMs.clear();
    return indices;
  }
}
