import { readServerEnv } from "./ServerEnv";
import { applyMigrations, openDatabase } from "./services/db/client";

// `npm run db:migrate` : met la base de `DATABASE_URL` au niveau des tables.
const connection = openDatabase(readServerEnv().databaseUrl);
try {
  await applyMigrations(connection.db);
  console.log("life database is up to date");
} finally {
  await connection.close();
}
