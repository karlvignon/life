import { clearAttributes } from "../attributes/modifiers";
import type { Command, CommandResult, MatchState } from "../types";

type ClearMapCommand = Extract<Command, { type: "clearMap" }>;

/**
 * Vide la carte : plus aucune cellule, sans effet de mort, et plus aucun
 * modificateur, même permanent. Les numéros de vie et les rangs de
 * modificateur ne repartent pas de zéro.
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
  state.plants.condemned.clear();
  clearAttributes(state.attributes);
  return {
    ok: true,
    events: [{ playerId: null, type: "mapCleared", payload: {} }],
  };
}
