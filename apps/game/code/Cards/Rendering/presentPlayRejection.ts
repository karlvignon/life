import type { CardPlayRejection } from "../Resources/CardFacts.resource";

/** Durée d'affichage d'un refus, en millisecondes de temps réel. */
export const PLAY_NOTICE_DURATION_MS = 2_500;

const MESSAGES: Readonly<Record<CardPlayRejection, string>> = Object.freeze({
  "insufficient-stamina": "Pas assez de stamina",
  "out-of-seed-range": "Hors de portée de semis",
  "out-of-bounds": "Hors de la carte",
  "essence-conflict": "Case occupée par une autre essence",
  "occupied-pending": "Case déjà prise",
  "not-in-hand": "Cette carte n'est plus en main",
  "unknown-card": "Carte inconnue",
  "unknown-player": "Joueur inconnu",
  "missing-player": "Joueur inconnu",
  "empty-placement": "Pose impossible",
  "duplicate-position": "Pose impossible",
  "invalid-command": "Pose impossible",
  "invalid-placement": "Pose impossible",
});

/** Phrase montrée au joueur quand sa carte n'a pas été jouée. */
export function describePlayRejection(reason: CardPlayRejection): string {
  return MESSAGES[reason];
}
