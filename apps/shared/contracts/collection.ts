import { z } from "zod";
import { Identifier } from "./messages/fields";

/**
 * Contrat de la collection et du deck d'un compte, hors partie : ce que les
 * routes `/collection*` reçoivent et répondent. Toutes demandent le jeton du
 * compte (`Authorization: Bearer`).
 */

/** Borne de forme, au large de ce qu'un deck permet. */
export const SAVE_DECK_MAX_CARDS = 64;

/** Une cellule d'une carte créée, telle qu'elle a été dessinée. */
export interface CreatedCardCellDto {
  readonly x: number;
  readonly y: number;
  readonly familyId: string;
  /** Absente : l'essence type de la famille. */
  readonly essenceId?: string;
  readonly powerIds?: ReadonlyArray<string>;
}

/**
 * Une carte créée par le joueur : ses dessins suffisent à la refaire. Elle en
 * a un par type de grille où elle a été dessinée ; une partie ne joue que
 * celui de sa grille.
 */
export interface CreatedCardDto {
  readonly id: string;
  readonly label: string;
  readonly drawings: {
    readonly square?: ReadonlyArray<CreatedCardCellDto>;
    readonly hex?: ReadonlyArray<CreatedCardCellDto>;
  };
}

/** Réponse de toute route de collection qui aboutit. */
export interface CollectionDto {
  /** Cartes créées du compte, de la plus ancienne à la plus récente. */
  readonly cards: ReadonlyArray<CreatedCardDto>;
  /** Son deck : identifiants de cartes du jeu ou de `cards`, dans l'ordre. */
  readonly deck: ReadonlyArray<string>;
}

/** `POST /collection/deck` : remplacer son deck par ces cartes. */
export const SaveDeckDto = z.object({
  cardIds: z.array(Identifier).max(SAVE_DECK_MAX_CARDS),
});
export type SaveDeckDto = z.infer<typeof SaveDeckDto>;

/** `POST /collection/remove-card` : ne plus garder cette carte créée. */
export const RemoveCardDto = z.object({ cardId: Identifier });
export type RemoveCardDto = z.infer<typeof RemoveCardDto>;

/** Pourquoi une route de collection refuse (`{ error }`). */
export const COLLECTION_ERROR = {
  /** Jeton absent, faux ou périmé : 401. */
  unauthorized: "unauthorized",
  /** Ces cartes ne font pas un deck : 400. */
  deckInvalid: "deck_invalid",
  /** Le compte n'a pas cette carte : 404. */
  cardNotFound: "card_not_found",
  /** Le serveur ne peut pas répondre : rien à corriger côté joueur. 503. */
  unavailable: "unavailable",
} as const;

export type CollectionErrorCode =
  (typeof COLLECTION_ERROR)[keyof typeof COLLECTION_ERROR];
