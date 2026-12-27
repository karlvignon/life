import { matchContent } from "../content";
import { isInHand, removeFromHand } from "../player/hand";
import type { Command, CommandResult, MatchState } from "../types";

type RemoveCardCommand = Extract<Command, { type: "removeCard" }>;

/**
 * Retire une carte behavior de la main d'un joueur, sans la jouer ni la
 * rendre à son LootPool. Un réglage : en jeu, seule une carte créée se retire
 * (`discardCard`).
 */
export function removeCard(
  state: MatchState,
  { playerId, cardId }: RemoveCardCommand,
): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const player = state.players.get(playerId);
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  if (!isInHand(player, cardId)) return { ok: false, code: "CARD_NOT_IN_HAND" };
  if (!matchContent(state).cards.getCard(cardId)?.graft) {
    return { ok: false, code: "CARD_NOT_BEHAVIOR" };
  }

  // 2. Modifications : ne peuvent plus échouer.
  removeFromHand(player, cardId);
  return { ok: true };
}
