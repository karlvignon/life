import type { Card } from "@/shared/content/cards/Card";
import { removeFromHand } from "../player/hand";
import { canAfford, spendStamina } from "../player/stamina";
import type { PlayerState } from "../player/player";
import type { CommandResult, MatchState } from "../types";

/** Ce que la carte coûte dans cette partie : rien quand le coût est coupé. */
function costOf(state: MatchState, card: Card): number {
  return state.cards.rules.staminaCostsDisabled ? 0 : card.staminaCost;
}

export function canPlay(
  state: MatchState,
  player: PlayerState,
  card: Card,
): boolean {
  return canAfford(player, costOf(state, card));
}

/**
 * Suite d'une carte jouée, quoi qu'elle ait fait sur la carte : elle se paie,
 * quitte la main si elle est à usage unique, et s'annonce à son joueur.
 */
export function completePlay(
  state: MatchState,
  player: PlayerState,
  card: Card,
  commandId: string,
): CommandResult {
  spendStamina(player, costOf(state, card));
  if (card.consumable) removeFromHand(player, card.id);
  return {
    ok: true,
    events: [
      {
        playerId: player.id,
        type: "cardPlayed",
        payload: { commandId, cardId: card.id },
      },
    ],
  };
}
