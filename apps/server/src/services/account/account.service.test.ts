import { like } from "drizzle-orm";
import { afterAll } from "vitest";
import { readTestDatabaseUrl } from "../../ServerEnv";
import {
  applyMigrations,
  openDatabase,
  type DatabaseConnection,
} from "../db/client";
import { accounts } from "../db/tables";
import { createAccountService } from "./account.service";
import {
  accountServiceContract,
  TEST_EMAIL_DOMAIN,
} from "./Testing/accountServiceContract";
import { memoryAccounts } from "./Testing/memoryAccounts";

const DATABASE_URL = readTestDatabaseUrl();

accountServiceContract("memoryAccounts", memoryAccounts);

// Sur le vrai Postgres, si `DATABASE_URL` en désigne un (`npm run db:up`) ;
// sautée sinon : `npm test` ne demande rien d'installé.
let connection: DatabaseConnection | undefined;
let migrated: Promise<void> | undefined;

accountServiceContract(
  "createAccountService (Postgres)",
  () => {
    connection ??= openDatabase(DATABASE_URL!);
    const { db } = connection;
    migrated ??= applyMigrations(db);
    const ready = migrated;
    const service = createAccountService(db);
    // La base est mise à niveau avant la première requête du test.
    return {
      findByEmail: async (email) => (await ready, service.findByEmail(email)),
      findById: async (id) => (await ready, service.findById(id)),
      create: async (account) => (await ready, service.create(account)),
    };
  },
  DATABASE_URL === null,
);

afterAll(async () => {
  // La base sert aussi au développement : les comptes de ces tests en sortent.
  await connection?.db
    .delete(accounts)
    .where(like(accounts.email, `%${TEST_EMAIL_DOMAIN}`));
  await connection?.close();
});
