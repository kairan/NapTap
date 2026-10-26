import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { connectPostgres, sqlStatements } from "../src/backup/server/sql.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = join(root, "migrations");

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is not set; nothing to migrate (the JSON dev store needs no schema).");
    process.exit(1);
  }

  const sql = connectPostgres(url);
  try {
    await sql.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    const files = readdirSync(migrationsDir)
      .filter((name) => /^\d+.*\.sql$/.test(name))
      .sort();
    for (const file of files) {
      const applied = await sql.query("SELECT 1 FROM schema_migrations WHERE id = $1", [file]);
      if (applied.rows.length > 0) {
        console.log(`skip ${file}`);
        continue;
      }
      const script = readFileSync(join(migrationsDir, file), "utf8");
      await sql.transaction(async (client) => {
        for (const statement of sqlStatements(script)) {
          await client.query(statement);
        }
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
      });
      console.log(`applied ${file}`);
    }
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
