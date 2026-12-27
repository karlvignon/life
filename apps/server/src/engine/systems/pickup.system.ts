import {
  MAXIMUM_PICKUPS,
  PICKUP_KINDS,
  PICKUP_RESPAWN_CYCLES,
  type PickupKind,
} from "@/shared/content/loots";
import { unpackIndex, type CellIndex } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import { gridOf, type BoardState } from "../board/board";
import { surroundingPlayerAt } from "../capture/capture";
import { drawIndex, placePickup, removePickup } from "../loots/loots";
import { drawLoot } from "../loots/pools";
import { addToHand } from "../player/hand";
import type { EngineEvent, MatchState } from "../types";

/**
 * Ramasse les pickups dont la condition est remplie, puis en fait
 * réapparaître. Rend ce qu'il faut annoncer à qui a gagné une carte.
 *
 * Tourne à chaque pas, après toutes les naissances du pas et avant la règle
 * de mort : une cellule qui arrive sur un pickup le ramasse même si elle
 * meurt aussitôt, et la dernière voisine posée suffit à l'encercler. Une
 * cellule née de la règle de mort compte au pas suivant.
 */
export function pickupSystem(state: MatchState): EngineEvent[] {
  const events = collectPickups(state);
  respawnPickup(state);
  return events;
}

function collectPickups(state: MatchState): EngineEvent[] {
  const { board, loots } = state;
  const events: EngineEvent[] = [];
  for (const [index, { kind }] of loots.pickups) {
    const outcome = pickupOutcome(board, index, kind);
    if (!outcome) continue;
    removePickup(loots, index);
    if (outcome.pickedBy === null) continue;

    const player = state.players.get(outcome.pickedBy);
    const loot = player && drawLoot(state, player.id);
    // Une cellule à personne, ou un LootPool sans rien à donner : le pickup
    // est perdu.
    if (!loot) continue;
    addToHand(player, loot.cardId);
    events.push({
      playerId: player.id,
      type: "lootPicked",
      payload: { cardId: loot.cardId, ...unpackIndex(index, board.width) },
    });
  }
  return events;
}

/** Fin d'un pickup : ramassé par ce joueur, ou détruit (`null`). */
interface PickupOutcome {
  readonly pickedBy: PlayerId | null;
}

/** Ce qui arrive à ce pickup à ce pas ; `null` : il reste là. */
function pickupOutcome(
  board: BoardState,
  index: CellIndex,
  kind: PickupKind,
): PickupOutcome | null {
  const cell = board.cells.get(index);
  switch (kind) {
    case "stepOn":
      return cell ? { pickedBy: cell.playerId } : null;
    case "surround": {
      // Une cellule est arrivée dessus avant qu'il soit encerclé.
      if (cell) return { pickedBy: null };
      const playerId = surroundingPlayerAt(board, index);
      return playerId === null ? null : { pickedBy: playerId };
    }
  }
}

/** Tous les `PICKUP_RESPAWN_CYCLES` cycles, un pickup de plus sur la carte. */
function respawnPickup(state: MatchState): void {
  const { loots, clock } = state;
  if (
    loots.seed === null ||
    !clock.cycleOpened ||
    clock.cycle % PICKUP_RESPAWN_CYCLES !== 0 ||
    loots.pickups.size >= MAXIMUM_PICKUPS ||
    [...loots.pools.values()].every((pool) => pool.length === 0)
  ) {
    return;
  }
  const sites = respawnSites(state);
  if (sites.length === 0) return;
  const index = sites[drawIndex(loots, sites.length)]!;
  placePickup(
    loots,
    index,
    PICKUP_KINDS[drawIndex(loots, PICKUP_KINDS.length)]!,
  );
}

/**
 * Cases où un pickup peut réapparaître : libres, sans pickup, pas au bord (il
 * faut pouvoir l'encercler), et pas déjà encerclées, où il serait gagné
 * d'office.
 */
function respawnSites({ board, loots }: MatchState): CellIndex[] {
  const grid = gridOf(board);
  const sites: CellIndex[] = [];
  for (let index = 0; index < board.width * board.height; index += 1) {
    if (board.cells.has(index) || loots.pickups.has(index)) continue;
    let neighbors = 0;
    grid.forEachNeighborIndex(index, () => {
      neighbors += 1;
    });
    if (neighbors < grid.neighborOffsets.length) continue;
    if (surroundingPlayerAt(board, index) !== null) continue;
    sites.push(index);
  }
  return sites;
}
