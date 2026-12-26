import { like } from "drizzle-orm";
import { afterAll } from "vitest";
import { readTestDatabaseUrl } from "../../ServerEnv";
import {
  applyMigrations,
  openDatabase,
  type DatabaseConnection,
} from "../db/client";
import { accounts } from "../db/tables";
import { memoryStores } from "../Testing/memoryServices";
import { createAccountService } from "./account.service";
import { createCollectionService } from "./collection.service";
import { createDeckService } from "./deck.service";
import {
  accountCardsContract,
  CARDS_TEST_EMAIL_DOMAIN,
} from "./Testing/accountCardsContract";

const DATABASE_URL = readTestDatabaseUrl();

accountCardsContract("memory stores", memoryStores);

// Sur le vrai Postgres, si `DATABASE_URL` en désigne un (`npm run db:up`) ;
// sautée sinon : `npm test` ne demande rien d'installé.
let connection: DatabaseConnection | undefined;
let migrated: Promise<void> | undefined;

accountCardsContract(
  "Postgres stores",
  () => {
    connection ??= openDatabase(DATABASE_URL!);
    const { db } = connection;
    migrated ??= applyMigrations(db);
    const ready = migrated;
    const stores = {
      accounts: createAccountService(db),
      collection: createCollectionService(db),
      decks: createDeckService(db),
    };
    // La base est mise à niveau avant la première requête du test : tout
    // test commence par ouvrir un compte.
    return {
      ...stores,
      accounts: {
        ...stores.accounts,
        create: async (account) => (
          await ready,
          stores.accounts.create(account)
        ),
      },
      collection: {
        ...stores.collection,
        list: async (id) => (await ready, stores.collection.list(id)),
        remove: async (id, cardId) => (
          await ready,
          stores.collection.remove(id, cardId)
        ),
      },
      decks: {
        ...stores.decks,
        find: async (id) => (await ready, stores.decks.find(id)),
      },
    };
  },
  DATABASE_URL === null,
);

afterAll(async () => {
  // La base sert aussi au développement : les comptes de ces tests en
  // sortent, et leurs cartes et decks avec eux.
  await connection?.db
    .delete(accounts)
    .where(like(accounts.email, `%${CARDS_TEST_EMAIL_DOMAIN}`));
  await connection?.close();
});
