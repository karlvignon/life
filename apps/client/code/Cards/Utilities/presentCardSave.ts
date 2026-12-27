import type { CardSaveResult } from "@/shared/contracts/events";
import { message, type Message } from "../../Core/I18n/Message";

/** Ce que le joueur lit du sort d'une carte qu'il a demandé de garder. */
export interface CardSaveNotice {
  readonly text: Message;
  /** Faux : la carte n'est pas gardée, elle reste jouable dans la partie. */
  readonly success: boolean;
}

const NOTICES: Readonly<Record<CardSaveResult, CardSaveNotice>> = Object.freeze(
  {
    saved: { text: message("cards:save.saved"), success: true },
    full: { text: message("cards:save.full"), success: false },
    unavailable: { text: message("cards:save.unavailable"), success: false },
  },
);

export function describeCardSave(result: CardSaveResult): CardSaveNotice {
  return NOTICES[result];
}
