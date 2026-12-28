import type { CellIndex, CellOffset, MapGrid } from "@/shared/content/map/grid";
import { variationTarget } from "../../weather/weather";

/**
 * Nombre de [0, 1] tiré du cycle et d'une case : la même partie rejoue
 * pareil.
 */
export function tileDraw(index: CellIndex, cycle: number): number {
  // `+ 1` : le rang 0 de `variationTarget` n'est pas un tirage.
  return variationTarget(index + 1, Math.imul(cycle, 0x9e3779b1));
}

/**
 * L'une des cases `offsets` autour de `parent` qui est libre, tirée du cycle
 * et de la place du parent ; `undefined` s'il n'y en a aucune.
 */
export function drawFreeTile(
  grid: MapGrid,
  parent: CellIndex,
  offsets: ReadonlyArray<Readonly<CellOffset>>,
  isFree: (index: CellIndex) => boolean,
  cycle: number,
): CellIndex | undefined {
  const position = grid.positionOf(parent);
  const free = offsets
    .map((offset) => grid.translate(position, offset))
    .filter(({ x, y }) => grid.contains(x, y))
    .map(({ x, y }) => grid.indexOf(x, y))
    .filter(isFree);
  // Le tirage peut valoir exactement 1.
  const rank = Math.floor(tileDraw(parent, cycle) * free.length);
  return free[Math.min(free.length - 1, rank)];
}
