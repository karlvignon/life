import type { CellIndex, CellOffset, MapGrid } from "./grid";

/**
 * Recherche de chemin A*, écrite une fois pour toutes les grilles : elle ne
 * demande à la grille que ses cases « à côté » et la longueur d'un décalage.
 *
 * C'est l'algorithme décrit par The Knights of U (« Pathfinding on a
 * hexagonal grid – A* Algorithm ») :
 *
 * - chaque case visitée porte `G`, le nombre de pas depuis le départ, et
 *   `H`, ce qu'il reste au mieux jusqu'à la cible (`stepLength` : Manhattan
 *   sur des cases carrées, le plus grand écart cube sur des hexagones) ;
 * - la liste ouverte tient les cases à examiner, la liste fermée celles qui
 *   le sont déjà ; à chaque tour, la case ouverte de plus petit `F = G + H`
 *   est fermée et ses voisines praticables sont ouvertes, ou améliorées si
 *   ce chemin y mène plus vite ;
 * - la recherche finit quand la cible est fermée, ou quand il n'y a plus
 *   rien d'ouvert : aucun chemin.
 *
 * Deux cases de même `F` se départagent par le plus grand `G` (la plus
 * avancée), puis par le plus petit index : le même appel rend toujours le
 * même chemin.
 */
export function findAStarPath(
  grid: MapGrid,
  from: Readonly<CellOffset>,
  to: Readonly<CellOffset>,
  isBlocked: (index: CellIndex) => boolean,
): CellOffset[] {
  if (!grid.contains(from.x, from.y) || !grid.contains(to.x, to.y)) return [];
  const start = grid.indexOf(from.x, from.y);
  const target = grid.indexOf(to.x, to.y);
  if (start === target) return [{ x: from.x, y: from.y }];
  if (isBlocked(target)) return [];

  const remainingFrom = (position: Readonly<CellOffset>): number =>
    grid.stepLength(grid.offsetBetween(position, to));

  /** Pas depuis le départ, par le meilleur chemin connu. */
  const walked = new Map<CellIndex, number>([[start, 0]]);
  /** `F` de chaque case ouverte. */
  const open = new Map<CellIndex, number>([[start, remainingFrom(from)]]);
  const closed = new Set<CellIndex>();
  /** Case d'où le meilleur chemin connu arrive. */
  const cameFrom = new Map<CellIndex, CellIndex>();

  while (open.size > 0) {
    const current = cheapest(open, walked);
    open.delete(current);
    closed.add(current);
    if (current === target) return retrace(grid, cameFrom, start, target);

    const position = grid.positionOf(current);
    const steps = walked.get(current)! + 1;
    for (const offset of grid.adjacentOffsets) {
      const next = grid.translate(position, offset);
      if (!grid.contains(next.x, next.y)) continue;
      const index = grid.indexOf(next.x, next.y);
      if (closed.has(index) || isBlocked(index)) continue;
      const known = walked.get(index);
      if (known !== undefined && known <= steps) continue;
      walked.set(index, steps);
      cameFrom.set(index, current);
      open.set(index, steps + remainingFrom(next));
    }
  }
  return [];
}

/** La case ouverte à examiner : plus petit `F`, puis plus grand `G`, puis plus petit index. */
function cheapest(
  open: ReadonlyMap<CellIndex, number>,
  walked: ReadonlyMap<CellIndex, number>,
): CellIndex {
  let best = -1;
  let bestTotal = Infinity;
  let bestWalked = -1;
  for (const [index, total] of open) {
    const steps = walked.get(index)!;
    if (
      total < bestTotal ||
      (total === bestTotal &&
        (steps > bestWalked || (steps === bestWalked && index < best)))
    ) {
      best = index;
      bestTotal = total;
      bestWalked = steps;
    }
  }
  return best;
}

/** Le chemin, du départ à la cible, en remontant depuis la cible. */
function retrace(
  grid: MapGrid,
  cameFrom: ReadonlyMap<CellIndex, CellIndex>,
  start: CellIndex,
  target: CellIndex,
): CellOffset[] {
  const path: CellOffset[] = [];
  for (
    let index: CellIndex | undefined = target;
    index !== undefined;
    index = index === start ? undefined : cameFrom.get(index)
  ) {
    path.push(grid.positionOf(index));
  }
  return path.reverse();
}
