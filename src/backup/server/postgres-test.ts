import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll } from "vitest";
import { createPostgresStore } from "./postgres.ts";
import { fromPool, type PgPoolLike, type SqlExecutor } from "./sql.ts";
import type { BackupStore } from "./store.ts";

// Two layers run the same store suites (ADR 0001, Testing):
//
// - pg-mem: an in-process SQL engine. Fast, needs nothing, and always on. It does NOT isolate
//   BEGIN, roll back on ROLLBACK or lock on FOR UPDATE, so it can say nothing about races,
//   rollbacks or lock order. Its executor is serialized here to stand in for the lock.
// - A real Postgres, in CI (a service container) and anywhere NAPTAP_TEST_DATABASE_URL is set.
//   This one runs the concurrency tests too.
//
// In CI neither layer may skip: a layer that cannot start fails the file.

const migrationsDirectory = join(dirname(fileURLToPath(import.meta.url)), "../../../migrations");
// Every migration, in name order: the schema `pnpm run migrate` builds.
const initSql = readdirSync(migrationsDirectory)
  .filter((name) => /^\d+.*\.sql$/.test(name))
  .sort()
  .map((name) => readFileSync(join(migrationsDirectory, name), "utf8"))
  .join("\n");

const inCi = () => Boolean(process.env.CI);

/** One operation at a time, standing in for the row locks pg-mem lacks. */
function serialized(sql: SqlExecutor): SqlExecutor {
  let tail: Promise<unknown> = Promise.resolve();
  const turn = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = tail.then(operation);
    tail = result.catch(() => undefined);
    return result;
  };
  return {
    query: (text, values) => turn(() => sql.query(text, values)),
    transaction: (fn) => turn(() => sql.transaction(fn)),
    end: () => sql.end(),
  };
}

function createPgMemExecutor(): SqlExecutor {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { newDb } = require("pg-mem") as typeof import("pg-mem");
  // No `autoCreateForeignKeyIndices`: it would hide a foreign key that has no index.
  const db = newDb();
  db.public.none(initSql);
  const { Pool } = db.adapters.createPg();
  return serialized(fromPool(new Pool() as PgPoolLike));
}



/**
 * The pg-mem layer: a fresh in-memory database per call. Null on a machine where pg-mem
 * cannot run (a local skip). In CI that is an error: a layer that cannot start must not
 * pass by being absent.
 */
export function pgMemStoreFactory(): (() => SqlExecutor) | null {
  try {
    createPgMemExecutor();
    return createPgMemExecutor;
  } catch (error) {
    if (inCi()) throw new Error("pg-mem could not load or apply the migrations", { cause: error });
    return null;
  }
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * The URL a test run may use: a local server, or a database whose name ends in `_test`. The
 * app's own DATABASE_URL is refused outright, so a test can never reach the database the app
 * runs on by a mistake in the environment.
 */
export function assertTestDatabaseUrl(url: string, appUrl = process.env.DATABASE_URL): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("NAPTAP_TEST_DATABASE_URL is not a URL");
  }
  if (appUrl && appUrl.trim() === url.trim()) {
    throw new Error("NAPTAP_TEST_DATABASE_URL must not be DATABASE_URL");
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!LOCAL_HOSTS.has(parsed.hostname) && !database.endsWith("_test")) {
    throw new Error(
      `refusing to run the store tests on ${parsed.hostname}/${database}: use localhost or a database whose name ends in _test`,
    );
  }
  return parsed;
}

export type RealPostgres = {
  sql: SqlExecutor;
  /** A new store over the shared pool: another process, as far as the database can tell. */
  store(): BackupStore;
  /** Empties every table, so the next test starts from nothing. */
  reset(): Promise<void>;
  /** Every table of the test schema, with its row count. */
  rowCounts(): Promise<Record<string, number>>;
  close(): Promise<void>;
};

/**
 * A real Postgres from NAPTAP_TEST_DATABASE_URL, with a schema of its own for this file (so
 * parallel files never meet), dropped on close. Null when the variable is unset, unless
 * NAPTAP_REQUIRE_POSTGRES is set (the CI job): then the absence is the failure.
 */
export async function openRealPostgres(): Promise<RealPostgres | null> {
  const url = process.env.NAPTAP_TEST_DATABASE_URL?.trim();
  if (!url) {
    if (process.env.NAPTAP_REQUIRE_POSTGRES) {
      throw new Error("NAPTAP_REQUIRE_POSTGRES is set but NAPTAP_TEST_DATABASE_URL is not");
    }
    return null;
  }
  assertTestDatabaseUrl(url);

  const { Pool } = await import("pg");
  const schema = `t_${process.pid}_${Math.random().toString(36).slice(2, 10)}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  admin.on("error", () => undefined);
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new Pool({ connectionString: url, max: 12, options: `-c search_path=${schema}` });
  pool.on("error", () => undefined);
  await pool.query(initSql);
  const sql = fromPool(pool as unknown as PgPoolLike);

  return {
    sql,
    store: () => createPostgresStore(sql),
    async reset() {
      const tables = await tableNames();
      await pool.query(`TRUNCATE ${tables.join(", ")} CASCADE`);
    },
    async rowCounts() {
      const counts: Record<string, number> = {};
      for (const table of await tableNames()) {
        const result = await pool.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`);
        counts[table] = Number(result.rows[0].n);
      }
      return counts;
    },
    async close() {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    },
  };

  async function tableNames(): Promise<string[]> {
    const result = await pool.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_type = 'BASE TABLE'",
      [schema],
    );
    return result.rows.map((row) => row.table_name);
  }
}

export type StoreImplementation = {
  name: string;
  make: () => BackupStore;
  /** The database under `make`, for a test that watches the statements the store sends. */
  executor?: () => SqlExecutor;
  /** Run before each test, for an implementation that keeps its state between `make` calls. */
  reset?: () => Promise<void>;
};

/** The Postgres implementations the store suites run against, each under its own name. */
export async function postgresImplementations(): Promise<StoreImplementation[]> {
  const found: StoreImplementation[] = [];
  const memory = pgMemStoreFactory();
  if (memory) {
    found.push({
      name: "postgres (pg-mem)",
      make: () => createPostgresStore(memory()),
      executor: memory,
    });
  }
  const real = await openRealPostgres();
  if (real) {
    found.push({
      name: "postgres (real)",
      make: () => real.store(),
      executor: () => real.sql,
      reset: () => real.reset(),
    });
    afterAll(() => real.close());
  }
  return found;
}
