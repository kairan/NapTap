import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPostgresStore } from "./postgres.ts";
import { fromPool, sqlStatements, type PgPoolLike } from "./sql.ts";
import type { BackupStore } from "./store.ts";

const initSql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../migrations/001_init.sql"), "utf8");

function createPgMemStore(): BackupStore {
  // Lazy so the suite can skip if pg-mem is missing or refuses the schema.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { newDb } = require("pg-mem") as typeof import("pg-mem");
  const db = newDb({ autoCreateForeignKeyIndices: true });
  for (const statement of sqlStatements(initSql)) {
    db.public.none(statement);
  }
  const { Pool } = db.adapters.createPg();
  return createPostgresStore(fromPool(new Pool() as PgPoolLike));
}

/**
 * Factory for the existing store tests. Uses pg-mem so CI has a real SQL engine without a
 * hosted database. Returns null when pg-mem cannot load or cannot apply `migrations/001_init.sql`.
 * A live `NAPTAP_TEST_DATABASE_URL` is not required; using `DATABASE_URL` here would risk
 * wiping a production Neon branch if tests ran with the app's env.
 */
export function postgresStoreFactory(): (() => BackupStore) | null {
  try {
    createPgMemStore();
    return createPgMemStore;
  } catch {
    return null;
  }
}
