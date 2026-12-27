import { MAXIMUM_CARD_CAPACITY } from "@/shared/content/loots";
import { dealCardCopy } from "../cards/copies";
import { matchContent } from "../content";
import type { Command, CommandResult, MatchState } from "../types";

type GiveCardCommand = Extract<Command, { type: "giveCard" }>;

/**
 * Met en main un exemplaire neuf d'une carte behavior, comme si un pickup
 * l'avait donné, à la capacité demandée. Le LootPool du joueur ne change pas.
 */
export function giveCard(
  state: MatchState,
  { playerId, cardId, capacity }: GiveCardCommand,
): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const player = state.players.get(playerId);
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  const card = matchContent(state).cards.getCard(cardId);
  if (!card) return { ok: false, code: "CARD_UNKNOWN" };
  if (!card.graft) return { ok: false, code: "CARD_NOT_BEHAVIOR" };
  if (capacity > MAXIMUM_CARD_CAPACITY) {
    return { ok: false, code: "CARD_CAPACITY_INVALID" };
  }

  // 2. Modifications : ne peuvent plus échouer.
  dealCardCopy(state, player, card, capacity);
  return { ok: true };
}
