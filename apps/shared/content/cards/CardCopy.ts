import type { CardId } from "./Card.type";

/**
 * Exemplaire d'une carte behavior : le modèle dont il a tout, sauf sa
 * capacité, et son numéro.
 *
 * Son identifiant dit les trois : le client le lit dans sa main et refait la
 * carte, sans que la partie ait à la décrire à tous les joueurs.
 */
export interface CardCopy {
  /** Carte du jeu dont c'est un exemplaire. */
  readonly modelId: CardId;
  readonly capacity: number;
  /** Rang de l'exemplaire dans la partie, à partir de 1. */
  readonly number: number;
}

/**
 * Signature d'une carte behavior : la même pour deux exemplaires qui font
 * exactement la même chose — même pouvoir, même capacité.
 */
export function cardCopySignature({
  modelId,
  capacity,
}: Pick<CardCopy, "modelId" | "capacity">): string {
  return `${modelId}:${capacity}`;
}

/** `loot:poison:2#7` : la signature de l'exemplaire, puis son numéro. */
export function cardCopyId(copy: CardCopy): CardId {
  return `${cardCopySignature(copy)}#${copy.number}`;
}

const COPY_ID = /^(.+):([1-9]\d*)#([1-9]\d*)$/;

/** Lit l'identifiant d'un exemplaire ; `null` pour toute autre carte. */
export function parseCardCopyId(cardId: CardId): CardCopy | null {
  const match = COPY_ID.exec(cardId);
  if (!match) return null;
  return {
    modelId: match[1]!,
    capacity: Number(match[2]),
    number: Number(match[3]),
  };
}
