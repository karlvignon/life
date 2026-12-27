import type { Card } from "@/shared/content/cards/Card";
import type { CardId } from "@/shared/content/cards/Card.type";
import { cardCopyId } from "@/shared/content/cards/CardCopy";
import { addToHand } from "../player/hand";
import type { PlayerState } from "../player/player";
import type { MatchState } from "../types";

/**
 * Met en main un exemplaire neuf d'une carte behavior, à cette capacité, et
 * rend son identifiant. Deux exemplaires pareils sont deux cartes : la main
 * peut tenir les deux.
 *
 * L'identifiant suffit à refaire la carte (`CardCatalog.getCard`) : l'état ne
 * garde que le nombre d'exemplaires déjà donnés.
 */
export function dealCardCopy(
  state: MatchState,
  player: PlayerState,
  { modelId }: Card,
  capacity: number,
): CardId {
  state.cards.copies += 1;
  const cardId = cardCopyId({
    modelId,
    capacity,
    number: state.cards.copies,
  });
  addToHand(player, cardId);
  return cardId;
}
