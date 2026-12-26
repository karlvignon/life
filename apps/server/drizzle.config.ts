import { defineConfig } from "drizzle-kit";

/**
 * Sert à `npm run db:generate` seulement : dériver les migrations des tables.
 * Aucune base n'est jointe ; les migrations s'appliquent par
 * `npm run db:migrate` (`src/migrate.ts`).
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/services/db/tables.ts",
  out: "./src/services/db/migrations",
});
