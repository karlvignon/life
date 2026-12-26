import type { Command, CommandResult, MatchState } from "../types";

type SetCardRulesCommand = Extract<Command, { type: "setCardRules" }>;

/** Change les règles de partie des cartes ; un champ absent garde sa valeur. */
export function setCardRules(
  state: MatchState,
  cmd: SetCardRulesCommand,
): CommandResult {
  if (!state.players.has(cmd.playerId)) {
    return { ok: false, code: "PLAYER_NOT_FOUND" };
  }

  if (cmd.staminaCostsDisabled !== undefined) {
    state.cards.rules.staminaCostsDisabled = cmd.staminaCostsDisabled;
  }
  return { ok: true };
}
