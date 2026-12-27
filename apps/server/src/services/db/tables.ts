import {
  index,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import type { CollectionCard } from "@/shared/content/deck";

/**
 * Tables Postgres. Les migrations de `./migrations` en sont dérivées :
 * `npm run db:generate` après chaque changement ici.
 */

/** Un compte : ce qui survit aux parties d'un joueur. */
export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** En minuscules, sans espace autour : c'est ainsi qu'il est unique. */
  email: text("email").notNull().unique(),
  /** Jamais le mot de passe : son hachage salé (`<algo>$<sel>$<hachage>`). */
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Ce que garde la colonne `draft` : la carte et ses dessins, un par type de
 * grille. Une ligne écrite avant les dessins par type de grille ne garde
 * qu'un dessin, fait sur une grille carrée (`keptCard` la lit).
 */
export type StoredCreatedCard = CollectionCard | CustomCardDraft;

/**
 * Une carte créée par un joueur. Ses dessins suffisent à la refaire : ce
 * sont eux qui sont gardés, pas la carte.
 */
export const createdCards = pgTable(
  "created_cards",
  {
    /** `custom:<uuid>`, donné par la room où elle a été créée. */
    id: text("id").primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    draft: jsonb("draft").$type<StoredCreatedCard>().notNull(),
    /** Rang de création : l'ordre dans lequel le compte retrouve ses cartes. */
    rank: serial("rank").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("created_cards_account_idx").on(table.accountId)],
);

/** Le deck d'un compte ; aucune ligne tant qu'il n'en a pas composé. */
export const decks = pgTable("decks", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  /** Identifiants de cartes, dans l'ordre de la main. */
  cardIds: jsonb("card_ids").$type<string[]>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
