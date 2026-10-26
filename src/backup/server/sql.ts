import { Pool, neonConfig } from "@neondatabase/serverless";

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
  query: (text: string, values?: unknown[]) => Promise<PgResult>;
};
export type PgPoolLike = PgQueryable & {
  connect?: () => Promise<PgQueryable & { release: () => void }>;
  end?: () => Promise<void>;
};

function wrapResult<T extends object>(result: PgResult): QueryResult<T> {
  return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length };
}

/** Split a SQL file into statements, dropping comments. */
export function sqlStatements(script: string): string[] {
  return script
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*--[^\n]*$/gm, "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Wrap a node-postgres (or pg-mem / Neon) Pool so the store does not import either directly. */
export function fromPool(pool: PgPoolLike): SqlExecutor {
  const query: SqlClient["query"] = async (text, values) => wrapResult(await pool.query(text, values));
  return {
    query,
    async transaction(fn) {
      if (typeof pool.connect !== "function") {
        return fn({ query });
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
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

/** Neon WebSocket pool. Node 22 has `WebSocket`; older runtimes need a polyfill. */
export function connectPostgres(databaseUrl: string): SqlExecutor {
  if (typeof WebSocket !== "undefined") {
    neonConfig.webSocketConstructor = WebSocket;
  }
  return fromPool(new Pool({ connectionString: databaseUrl }));
}
