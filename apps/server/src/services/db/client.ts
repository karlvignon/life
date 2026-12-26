import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as tables from "./tables";

export type Database = NodePgDatabase<typeof tables>;

export interface DatabaseConnection {
  readonly db: Database;
  /** Rend les connexions : plus aucune requête ensuite. */
  close(): Promise<void>;
}

/** Ouvre la base. Rien n'est joint avant la première requête. */
export function openDatabase(url: string): DatabaseConnection {
  const pool = new pg.Pool({ connectionString: url });
  return {
    db: drizzle(pool, { schema: tables }),
    close: () => pool.end(),
  };
}

/** Met la base au niveau des tables de `./tables.ts`. Sans effet si elle y est. */
export async function applyMigrations(db: Database): Promise<void> {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
  });
}
