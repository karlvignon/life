import type { CardSaveResult } from "@/server/src/contracts/events";

/** Ce que le joueur lit du sort d'une carte qu'il a demandé de garder. */
export interface CardSaveNotice {
  readonly text: string;
  /** Faux : la carte n'est pas gardée, elle reste jouable dans la partie. */
  readonly success: boolean;
}

const NOTICES: Readonly<Record<CardSaveResult, CardSaveNotice>> = Object.freeze(
  {
    saved: { text: "Carte sauvegardée dans Your cards", success: true },
    full: {
      text: "Your cards est plein : carte non sauvegardée",
      success: false,
    },
    unavailable: {
      text: "Sauvegarde impossible pour le moment",
      success: false,
    },
  },
);

export function describeCardSave(result: CardSaveResult): CardSaveNotice {
  return NOTICES[result];
}
