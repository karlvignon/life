import { and, asc, count, eq } from "drizzle-orm";
import type { CustomCardDraft } from "../../content/cards/CustomCard";
import { COLLECTION_SIZE } from "../../content/deck";
import type { Database } from "../db/client";
import { accounts, createdCards } from "../db/tables";
import { isAccountId } from "./account.service";

/**
 * Ce qu'a donné la garde d'une carte : gardée, collection pleine
 * (`COLLECTION_SIZE`), ou identifiant déjà pris par une carte gardée.
 */
export type CardKept = "added" | "full" | "taken";

/** Les cartes créées par les comptes, où qu'elles soient gardées. */
export interface CollectionService {
  /** Cartes créées de ce compte, de la plus ancienne à la plus récente. */
  list(accountId: string): Promise<CustomCardDraft[]>;
  /** Garde cette carte pour ce compte, qui doit exister. */
  add(accountId: string, card: CustomCardDraft): Promise<CardKept>;
  /** Ne garde plus cette carte ; faux si le compte ne l'a pas. */
  remove(accountId: string, cardId: string): Promise<boolean>;
}

/** Les cartes créées en base Postgres. */
export function createCollectionService(db: Database): CollectionService {
  return {
    async list(accountId) {
      if (!isAccountId(accountId)) return [];
      const rows = await db
        .select({ draft: createdCards.draft })
        .from(createdCards)
        .where(eq(createdCards.accountId, accountId))
        .orderBy(asc(createdCards.rank));
      return rows.map(({ draft }) => draft);
    },
    add(accountId, card) {
      if (!isAccountId(accountId)) throw unknownAccount(accountId);
      return db.transaction(async (tx) => {
        // Deux gardes en même temps pour un compte passent l'une après
        // l'autre : la limite ne se dépasse pas.
        const [account] = await tx
          .select({ id: accounts.id })
          .from(accounts)
          .where(eq(accounts.id, accountId))
          .for("update");
        if (!account) throw unknownAccount(accountId);
        const [{ kept } = { kept: 0 }] = await tx
          .select({ kept: count() })
          .from(createdCards)
          .where(eq(createdCards.accountId, accountId));
        if (kept >= COLLECTION_SIZE) return "full";
        const added = await tx
          .insert(createdCards)
          .values({ id: card.id, accountId, draft: card })
          .onConflictDoNothing()
          .returning({ id: createdCards.id });
        return added.length > 0 ? "added" : "taken";
      });
    },
    async remove(accountId, cardId) {
      if (!isAccountId(accountId)) return false;
      const removed = await db
        .delete(createdCards)
        .where(
          and(
            eq(createdCards.accountId, accountId),
            eq(createdCards.id, cardId),
          ),
        )
        .returning({ id: createdCards.id });
      return removed.length > 0;
    },
  };
}

function unknownAccount(accountId: string): Error {
  return new RangeError(`Unknown account: ${accountId}`);
}
