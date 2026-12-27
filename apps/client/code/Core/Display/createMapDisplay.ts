import type { GridKind } from "@/shared/content/map/grid";
import { hexDisplay } from "./hexDisplay";
import type { MapDisplay } from "./MapDisplay";
import { squareDisplay } from "./squareDisplay";

/**
 * Les affichages qu'une carte peut prendre, un par forme de case. En ajouter
 * un : son fichier, qui répond à `MapDisplay`, et sa ligne ici.
 */
const MAP_DISPLAYS: Readonly<
  Record<GridKind, (cellSize: number) => MapDisplay>
> = Object.freeze({ square: squareDisplay, hex: hexDisplay });

/**
 * L'affichage d'une carte de cette forme de case, pour une case de
 * `cellSize` pixels (`MapDisplay.cellSize`).
 */
export function createMapDisplay(kind: GridKind, cellSize: number): MapDisplay {
  if (!Number.isFinite(cellSize) || cellSize <= 0) {
    throw new RangeError("cell size must be a positive number");
  }
  return MAP_DISPLAYS[kind](cellSize);
}
