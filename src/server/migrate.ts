import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { SqlExecutor } from "./sql.ts";

// Any constant: two runs take the same lock, so one waits for the other.
const MIGRATE_LOCK = 7_424_001;

/**
 * Applies the `NNN_name.sql` files in `directory` that `schema_migrations` does not list yet, in
 * name order. Everything runs in one transaction under an advisory lock: a second run started at
 * the same time waits, then finds the work done and skips it, instead of failing half way on
 * `CREATE TABLE`. Each file goes to the server whole, as one simple-protocol query, so it may
 * hold any number of statements, and `;` inside a string or a function body is no problem.
 * One transaction also means no `CREATE INDEX CONCURRENTLY` here; a migration that needs it needs
 * its own runner. The script runs without the app's statement and lock timeouts.
 */
export async function runMigrations(
  sql: SqlExecutor,
  directory: string,
  log: (line: string) => void = console.log,
): Promise<void> {
  const files = readdirSync(directory)
    .filter((name) => /^\d+.*\.sql$/.test(name))
    .sort();
  await sql.transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATE_LOCK]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    for (const file of files) {
      const applied = await client.query("SELECT 1 FROM schema_migrations WHERE id = $1", [file]);
      if (applied.rows.length > 0) {
        log(`skip ${file}`);
        continue;
      }
      await client.query(readFileSync(join(directory, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
      log(`applied ${file}`);
    }
  });
}
