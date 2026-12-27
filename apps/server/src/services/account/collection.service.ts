import { and, asc, count, eq, inArray } from "drizzle-orm";
import { cardSignature } from "@/shared/content/cards/CardSignature";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import {
  COLLECTION_SIZE,
  collectionCardOf,
  drawingOf,
  drawnGridKinds,
  withKnownContent,
  type CollectionCard,
} from "@/shared/content/deck";
import type { GridKind } from "@/shared/content/map/grid";
import type { Database } from "../db/client";
import { accounts, createdCards, type StoredCreatedCard } from "../db/tables";
import { isAccountId } from "./account.service";

/**
 * Ce qu'a donné la garde d'une carte : gardée, collection pleine
 * (`COLLECTION_SIZE`), ou identifiant déjà pris par une carte gardée.
 */
export type CardKept = "added" | "full" | "taken";

/** Les cartes créées par les comptes, où qu'elles soient gardées. */
export interface CollectionService {
  /** Cartes créées de ce compte, de la plus ancienne à la plus récente. */
  list(accountId: string): Promise<CollectionCard[]>;
  /** Garde cette carte pour ce compte, qui doit exister. */
  add(accountId: string, card: CollectionCard): Promise<CardKept>;
  /**
   * Garde ce dessin, fait sur une grille `gridKind`, pour ce compte, qui doit
   * exister, sans jamais garder deux fois le même (`cardSignature`). Il
   * devient le dessin, pour cette grille, de la carte gardée `replacedId`,
   * celle dont il est une nouvelle version ; à défaut, de celle qui a déjà sa
   * signature sur cette grille. Cette carte garde son identifiant, son rang,
   * son nom et ses dessins pour les autres grilles : un deck qui la cite la
   * joue sous son nouveau dessin. Sans carte à remplacer, il s'ajoute.
   *
   * Répond l'identifiant de la carte gardée qui porte le dessin ; `null` s'il
   * n'a pas pu s'ajouter (collection pleine, identifiant déjà pris).
   */
  save(
    accountId: string,
    card: CustomCardDraft,
    gridKind: GridKind,
    replacedId?: string,
  ): Promise<string | null>;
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
      return rows.map(({ draft }) => keptCard(draft));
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
    save(accountId, card, gridKind, replacedId) {
      if (!isAccountId(accountId)) throw unknownAccount(accountId);
      return db.transaction(async (tx) => {
        // Comme `add` : les gardes d'un compte passent l'une après l'autre.
        const [account] = await tx
          .select({ id: accounts.id })
          .from(accounts)
          .where(eq(accounts.id, accountId))
          .for("update");
        if (!account) throw unknownAccount(accountId);
        const kept = await tx
          .select({ draft: createdCards.draft })
          .from(createdCards)
          .where(eq(createdCards.accountId, accountId))
          .orderBy(asc(createdCards.rank));
        const { target, duplicateIds } = savePlan(
          kept.map(({ draft }) => keptCard(draft)),
          card,
          gridKind,
          replacedId,
        );
        if (!target) {
          if (kept.length >= COLLECTION_SIZE) return null;
          const added = await tx
            .insert(createdCards)
            .values({
              id: card.id,
              accountId,
              draft: collectionCardOf(card, gridKind),
            })
            .onConflictDoNothing()
            .returning({ id: createdCards.id });
          return added.length > 0 ? card.id : null;
        }
        await tx
          .update(createdCards)
          .set({ draft: target })
          .where(eq(createdCards.id, target.id));
        if (duplicateIds.length > 0) {
          await tx
            .delete(createdCards)
            .where(
              and(
                eq(createdCards.accountId, accountId),
                inArray(createdCards.id, duplicateIds),
              ),
            );
        }
        return target.id;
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

/**
 * Ce que la garde d'un dessin, fait sur une grille `gridKind`, change dans
 * une collection : la carte gardée qui le prend, telle qu'elle devient
 * (`null` s'il s'ajoute), et celles qui ne sont plus gardées. Une carte qui
 * avait déjà cette signature sur cette grille n'est plus gardée si elle n'a
 * pas d'autre dessin : avec un dessin pour une autre grille, elle reste une
 * carte à part. Le même calcul en base et en mémoire.
 */
export function savePlan(
  kept: ReadonlyArray<CollectionCard>,
  card: CustomCardDraft,
  gridKind: GridKind,
  replacedId?: string,
): { target: CollectionCard | null; duplicateIds: string[] } {
  const signature = cardSignature(card.cells);
  const same = kept.filter((other) => {
    const cells = drawingOf(other, gridKind);
    return cells !== undefined && cardSignature(cells) === signature;
  });
  const replaced = kept.find(({ id }) => id === replacedId) ?? same[0];
  if (!replaced) return { target: null, duplicateIds: [] };
  return {
    target: {
      ...replaced,
      drawings: { ...replaced.drawings, [gridKind]: card.cells },
    },
    duplicateIds: same
      .filter(
        (other) =>
          other.id !== replaced.id &&
          drawnGridKinds(other).every((kind) => kind === gridKind),
      )
      .map(({ id }) => id),
  };
}

/** Type de grille des dessins gardés avant qu'une carte en ait plusieurs. */
const FIRST_GRID_KIND: GridKind = "square";

/**
 * La carte que dit une ligne gardée. Une ligne d'avant les dessins par type
 * de grille ne porte qu'un dessin, fait sur une grille carrée. Ce que le jeu
 * ne connaît plus en est ôté (`withKnownContent`) ; la ligne reste telle quelle.
 */
export function keptCard(stored: StoredCreatedCard): CollectionCard {
  return withKnownContent(
    "drawings" in stored ? stored : collectionCardOf(stored, FIRST_GRID_KIND),
  );
}

function unknownAccount(accountId: string): Error {
  return new RangeError(`Unknown account: ${accountId}`);
}
