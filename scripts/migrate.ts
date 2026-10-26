import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runMigrations } from "../src/backup/server/migrate.ts";
import { connectPostgres } from "../src/backup/server/sql.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function main(): Promise<void> {
  // The unpooled URL is the right one for DDL (Neon's pooler does not suit schema changes).
  const url = (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)?.trim();
  if (!url) {
    console.error(
      "DATABASE_URL (or DATABASE_URL_UNPOOLED) is not set; nothing to migrate (the JSON dev store needs no schema).",
    );
    process.exit(1);
  }

  // No statement or lock timeout: a second run waits for the first, and DDL may take a while.
  const sql = connectPostgres(url, { timeouts: false });
  try {
    await runMigrations(sql, join(root, "migrations"));
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
