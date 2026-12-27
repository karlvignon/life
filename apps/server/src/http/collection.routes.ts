import { createEndpoint } from "@colyseus/core";
import { AUTH_ERROR } from "@/shared/contracts/account";
import {
  COLLECTION_ERROR,
  RemoveCardDto,
  SaveDeckDto,
  type CollectionDto,
} from "@/shared/contracts/collection";
import { deckIssues } from "@/shared/content/deck";
import { loadAccountCards } from "../services/account/deck.service";
import type { Services } from "../services/services";

/** Ce qu'un point d'entrée lit de la requête et sait répondre. */
interface RequestContext {
  getHeader(name: string): string | null;
  error(
    status:
      "BAD_REQUEST" | "UNAUTHORIZED" | "NOT_FOUND" | "SERVICE_UNAVAILABLE",
    body: { error: string },
  ): Error;
}

/**
 * Routes de la collection et du deck d'un compte, hors partie. Toutes
 * demandent le jeton du compte en `Authorization: Bearer`, et répondent sa
 * collection à jour (`CollectionDto`) :
 *
 * - `GET /collection` ;
 * - `POST /collection/deck` `{ cardIds }` : remplace son deck ;
 * - `POST /collection/remove-card` `{ cardId }` : ne garde plus une carte
 *   créée.
 *
 * Un refus répond `{ error }`, un code de `COLLECTION_ERROR`. Une carte ne
 * se crée qu'en partie : la room la garde si son auteur le demande
 * (`rooms/MatchRoom.ts`).
 */
export function collectionEndpoints(services: Services) {
  /** Le compte du jeton présenté ; refuse la requête s'il n'en désigne pas. */
  const accountOf = async (ctx: RequestContext): Promise<string> => {
    const [scheme, token] = (ctx.getHeader("authorization") ?? "").split(" ");
    try {
      return await services.auth.verifyToken(
        scheme?.toLowerCase() === "bearer" ? token : undefined,
      );
    } catch (error) {
      // Seule une panne de la base n'est pas un jeton refusé.
      throw (error as Error).message === AUTH_ERROR.unavailable
        ? ctx.error("SERVICE_UNAVAILABLE", {
            error: COLLECTION_ERROR.unavailable,
          })
        : ctx.error("UNAUTHORIZED", { error: COLLECTION_ERROR.unauthorized });
    }
  };

  /** Une panne de la base ne dit rien d'elle au client. */
  const stored = async <T>(
    ctx: RequestContext,
    work: () => Promise<T>,
  ): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      console.error("collection storage failed", error);
      throw ctx.error("SERVICE_UNAVAILABLE", {
        error: COLLECTION_ERROR.unavailable,
      });
    }
  };

  const collectionOf = async (accountId: string): Promise<CollectionDto> => {
    const { created, deck } = await loadAccountCards(services, accountId);
    return { cards: created, deck: deck.cardIds };
  };

  return {
    collection: createEndpoint(
      "/collection",
      { method: "GET" },
      async (ctx): Promise<CollectionDto> => {
        const accountId = await accountOf(ctx);
        return stored(ctx, () => collectionOf(accountId));
      },
    ),
    saveDeck: createEndpoint(
      "/collection/deck",
      { method: "POST", body: SaveDeckDto },
      async (ctx): Promise<CollectionDto> => {
        const accountId = await accountOf(ctx);
        const { cardIds } = ctx.body;
        const created = await stored(ctx, () =>
          services.collection.list(accountId),
        );
        if (deckIssues(cardIds, created).length > 0) {
          throw ctx.error("BAD_REQUEST", {
            error: COLLECTION_ERROR.deckInvalid,
          });
        }
        return stored(ctx, async () => {
          await services.decks.save(accountId, cardIds);
          return collectionOf(accountId);
        });
      },
    ),
    removeCard: createEndpoint(
      "/collection/remove-card",
      { method: "POST", body: RemoveCardDto },
      async (ctx): Promise<CollectionDto> => {
        const accountId = await accountOf(ctx);
        const removed = await stored(ctx, () =>
          services.collection.remove(accountId, ctx.body.cardId),
        );
        if (!removed) {
          throw ctx.error("NOT_FOUND", {
            error: COLLECTION_ERROR.cardNotFound,
          });
        }
        // Son deck ne la cite plus : `resolveDeck` l'en sort à la lecture.
        return stored(ctx, () => collectionOf(accountId));
      },
    ),
  };
}
