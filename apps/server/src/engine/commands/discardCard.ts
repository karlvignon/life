import { isInHand, isOwnCard, removeFromHand } from "../player/hand";
import type { Command, CommandResult, MatchState } from "../types";

type DiscardCardCommand = Extract<Command, { type: "discardCard" }>;

/**
 * Retire de la main d'un joueur une carte qu'il a créée pendant la partie.
 * Les cartes avec lesquelles il est entré sont verrouillées. Les cellules que
 * la carte a déjà posées ne changent pas.
 */
export function discardCard(
  state: MatchState,
  cmd: DiscardCardCommand,
): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const player = state.players.get(cmd.playerId);
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  if (!isInHand(player, cmd.cardId)) {
    return { ok: false, code: "CARD_NOT_IN_HAND" };
  }
  if (!isOwnCard(player, cmd.cardId)) return { ok: false, code: "CARD_LOCKED" };

  // 2. Modifications : ne peuvent plus échouer.
  removeFromHand(player, cmd.cardId);
  return { ok: true };
}
