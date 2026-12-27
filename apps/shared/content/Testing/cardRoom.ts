import { STARTING_SEED_RANGE_VALUE } from "../cards/SeedRange";
import type { CellOffset } from "../map/grid";
import { createMatchContent } from "../matchContent";

export interface CardRoomRequest {
  /** Cellule dont la portée de semis accueille la carte : le spawn du joueur. */
  readonly near: CellOffset;
  /** Cases déjà occupées, ou réservées à une autre carte. */
  readonly taken: Iterable<CellOffset>;
  readonly grid: { readonly width: number; readonly height: number };
  /** Portée de semis de `near` ; celle d'un spawn par défaut. */
  readonly reach?: number;
}

/** Toutes les cases de l'emprise d'une carte posée à cette origine. */
export function cardFootprint(
  cardId: string,
  origin: CellOffset,
): CellOffset[] {
  const { width, height } = boundsOf(cardId);
  const cells: CellOffset[] = [];
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      cells.push({ x: origin.x + dx, y: origin.y + dy });
    }
  }
  return cells;
}

/**
 * Où poser cette carte pour qu'elle tienne : toute son emprise dans la
 * grille, dans la portée de `near`, et sur des cases libres. Une partie pose
 * ses fixtures au hasard : un test cherche sa place au lieu de la supposer.
 */
export function roomForCard(
  cardId: string,
  { near, taken, grid, reach = STARTING_SEED_RANGE_VALUE }: CardRoomRequest,
): CellOffset {
  const { width, height } = boundsOf(cardId);
  const occupied = new Set([...taken].map(({ x, y }) => `${x},${y}`));
  for (let y = near.y - reach; y + height - 1 <= near.y + reach; y += 1) {
    for (let x = near.x - reach; x + width - 1 <= near.x + reach; x += 1) {
      if (
        x < 0 ||
        y < 0 ||
        x + width > grid.width ||
        y + height > grid.height
      ) {
        continue;
      }
      const origin = { x, y };
      if (
        cardFootprint(cardId, origin).every(
          (cell) => !occupied.has(`${cell.x},${cell.y}`),
        )
      ) {
        return origin;
      }
    }
  }
  throw new Error(`no room for ${cardId} near (${near.x},${near.y})`);
}

function boundsOf(cardId: string): { width: number; height: number } {
  const card = createMatchContent().cards.getCard(cardId);
  if (!card) throw new Error(`unknown card: ${cardId}`);
  return card.pattern.getBounds();
}
