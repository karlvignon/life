import { clearAttributes } from "../attributes/modifiers";
import { clearSpores } from "../board/board";
import { placeStartingFixtures } from "../fixtures/fixtures";
import { clearPickups } from "../loots/loots";
import type { Command, CommandResult, MatchState } from "../types";

type ClearMapCommand = Extract<Command, { type: "clearMap" }>;

/**
 * Vide la carte : plus aucune cellule, sans effet de mort, plus aucun spore,
 * et plus aucun modificateur, même permanent. Les numéros de vie et les rangs de
 * modificateur ne repartent pas de zéro.
 *
 * Les fixtures de départ sont reposées aussitôt, comme au lancement : chaque
 * joueur garde un spawn où semer, et les sacred-trees ne sont plus à
 * personne. Sans elles, plus rien ne pourrait se poser sur la carte. Les
 * pickups de départ aussi ; mains et LootPools ne changent pas.
 */
export function clearMap(
  state: MatchState,
  cmd: ClearMapCommand,
): CommandResult {
  if (!state.players.has(cmd.playerId)) {
    return { ok: false, code: "PLAYER_NOT_FOUND" };
  }

  const { board } = state;
  for (const index of board.cells.keys()) board.touched.add(index);
  board.cells.clear();
  clearSpores(board);
  clearPickups(state.loots);
  state.plants.condemned.clear();
  clearAttributes(state.attributes);
  // Les cases sont libres et les joueurs n'ont pas changé : rien à refuser.
  if (state.layout) placeStartingFixtures(state, state.layout);
  return {
    ok: true,
    events: [{ playerId: null, type: "mapCleared", payload: {} }],
  };
}
