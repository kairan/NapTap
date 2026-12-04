import { Pool, neonConfig } from "@neondatabase/serverless";
import { attachDatabasePool } from "@vercel/functions";

export type QueryResult<T> = { rows: T[]; rowCount: number };

export interface SqlClient {
  query<T extends object = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
}

export interface SqlExecutor extends SqlClient {
  transaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T>;
  end(): Promise<void>;
}

type PgResult = { rows: object[]; rowCount?: number | null };
type PgQueryable = {
  query: (text: string, values?: unknown[]) => Promise<PgResult | PgResult[]>;
};
export type PgPoolLike = PgQueryable & {
  connect: () => Promise<PgQueryable & { release: () => void }>;
  end?: () => Promise<void>;
};

export type FromPoolOptions = {
  /**
   * Set at the start of every transaction (SET LOCAL), so one stuck query or lock wait ends
   * instead of holding a connection, and the request behind it, forever. A startup `options`
   * parameter would do the same, but Neon's pooled endpoint does not accept it.
   */
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
};

// A script of several statements (a migration) comes back from node-postgres as one result per
// statement; the last is the one that is kept.
function wrapResult<T extends object>(result: PgResult | PgResult[]): QueryResult<T> {
  const last = Array.isArray(result) ? result[result.length - 1] : result;
  return { rows: last.rows as T[], rowCount: last.rowCount ?? last.rows.length };
}

/** Wrap a node-postgres (or pg-mem / Neon) Pool so the store does not import either directly. */
export function fromPool(pool: PgPoolLike, options: FromPoolOptions = {}): SqlExecutor {
  if (typeof pool.connect !== "function") {
    // Running the work with no BEGIN and COMMIT would quietly drop atomicity.
    throw new Error("fromPool needs a pool with connect(): a transaction needs one connection");
  }
  const query: SqlClient["query"] = async (text, values) => wrapResult(await pool.query(text, values));
  return {
    query,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        if (options.statementTimeoutMs !== undefined) {
          // One round trip; `true` scopes both settings to this transaction.
          await client.query("SELECT set_config('statement_timeout', $1, true), set_config('lock_timeout', $2, true)", [
            `${options.statementTimeoutMs}ms`,
            `${options.lockTimeoutMs ?? options.statementTimeoutMs}ms`,
          ]);
        }
        const result = await fn({
          query: async (text, values) => wrapResult(await client.query(text, values)),
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // The rollback error would hide the reason the transaction failed.
        }
        throw error;
      } finally {
        client.release();
      }
    },
    async end() {
      if (typeof pool.end === "function") await pool.end();
    },
  };
}

// A function instance on a serverless host serves many requests and is frozen between them.
// A small pool with a short idle time keeps it from holding Neon connections it is not using.
const POOL_MAX = 5;
const IDLE_TIMEOUT_MS = 5_000;
const CONNECT_TIMEOUT_MS = 5_000;
const STATEMENT_TIMEOUT_MS = 15_000;

/**
 * Neon WebSocket pool. Node 22 has `WebSocket`; older runtimes need a polyfill.
 * `timeouts: false` is for a script (pnpm run migrate): a migration may wait on a lock or build an
 * index for longer than a request is allowed to.
 */
export function connectPostgres(databaseUrl: string, { timeouts = true }: { timeouts?: boolean } = {}): SqlExecutor {
  if (typeof WebSocket === "undefined") {
    throw new Error("connectPostgres needs a global WebSocket (Node 22 or later)");
  }
  neonConfig.webSocketConstructor = WebSocket;
  const pool = new Pool({
    connectionString: databaseUrl,
    max: POOL_MAX,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    // A client-side bound for single statements, which run outside a transaction.
    ...(timeouts ? { query_timeout: STATEMENT_TIMEOUT_MS + 5_000 } : {}),
  });
  // A connection that Neon drops while idle is reported here. With no listener it would be an
  // uncaught exception that takes the whole instance, and every request on it, down.
  pool.on("error", (error: Error) => console.error("[naptap] postgres pool error:", error.message));
  try {
    // Lets the platform keep the instance alive until idle connections are closed.
    attachDatabasePool(pool);
  } catch {
    // Outside Vercel there is nothing to attach to.
  }
  return fromPool(pool, timeouts ? { statementTimeoutMs: STATEMENT_TIMEOUT_MS, lockTimeoutMs: 10_000 } : {});
}

/** `$from, $from+1, ...`: a placeholder list for `IN (...)`, which pg-mem and Postgres both take. */
export function placeholders(from: number, count: number): string {
  return Array.from({ length: count }, (_, i) => `$${from + i}`).join(", ");
}

/** One INSERT of every row, numbered in order. Nothing is sent for no rows. */
export async function insertRows(client: SqlClient, table: string, columns: string[], rows: unknown[][], tail = "") {
  if (rows.length === 0) return;
  const values = rows
    .map((row, r) => `(${row.map((_, c) => `$${r * columns.length + c + 1}`).join(", ")})`)
    .join(", ");
  await client.query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES ${values} ${tail}`, rows.flat());
}
