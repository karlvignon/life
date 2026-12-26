import { eq } from "drizzle-orm";
import type { CardId } from "@/shared/content/cards/Card.type";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { resolveDeck, type Deck } from "@/shared/content/deck";
import type { Database } from "../db/client";
import { decks } from "../db/tables";
import { isAccountId } from "./account.service";
import type { CollectionService } from "./collection.service";

/** Les decks des comptes, où qu'ils soient gardés. */
export interface DeckService {
  /**
   * Les cartes du deck gardé, dans l'ordre ; `null` si ce compte n'en a
   * jamais composé.
   */
  find(accountId: string): Promise<CardId[] | null>;
  /** Remplace le deck de ce compte, qui doit exister. */
  save(accountId: string, cardIds: ReadonlyArray<CardId>): Promise<void>;
}

/** Les decks en base Postgres. */
export function createDeckService(db: Database): DeckService {
  return {
    async find(accountId) {
      if (!isAccountId(accountId)) return null;
      const [found] = await db
        .select({ cardIds: decks.cardIds })
        .from(decks)
        .where(eq(decks.accountId, accountId))
        .limit(1);
      return found?.cardIds ?? null;
    },
    async save(accountId, cardIds) {
      if (!isAccountId(accountId)) {
        throw new RangeError(`Unknown account: ${accountId}`);
      }
      const kept = [...cardIds];
      await db
        .insert(decks)
        .values({ accountId, cardIds: kept })
        .onConflictDoUpdate({
          target: decks.accountId,
          set: { cardIds: kept, updatedAt: new Date() },
        });
    },
  };
}

/** Ce qu'un compte garde de ses cartes d'une partie à l'autre. */
export interface AccountCards {
  /** Ses cartes créées, de la plus ancienne à la plus récente. */
  readonly created: ReadonlyArray<CustomCardDraft>;
  /** Le deck avec lequel il entre en partie. */
  readonly deck: Deck;
}

/**
 * Les cartes d'un compte : sa collection, et son deck tel qu'il se joue
 * aujourd'hui (`resolveDeck` : sans les cartes qui n'existent plus, par
 * défaut s'il n'en a pas composé). Pas de mélange : le jeu n'a pas de pioche.
 */
export async function loadAccountCards(
  services: {
    readonly collection: CollectionService;
    readonly decks: DeckService;
  },
  accountId: string,
): Promise<AccountCards> {
  const [created, saved] = await Promise.all([
    services.collection.list(accountId),
    services.decks.find(accountId),
  ]);
  return { created, deck: resolveDeck(saved, created) };
}
