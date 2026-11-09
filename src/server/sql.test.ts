// @vitest-environment node
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { fromPool, placeholders, type PgPoolLike } from "./sql.ts";

function fakePool(fail?: (text: string) => boolean) {
  const log: { text: string; values?: unknown[] }[] = [];
  let released = 0;
  const query = async (text: string, values?: unknown[]) => {
    log.push({ text, values });
    if (fail?.(text)) throw new Error(`failed: ${text}`);
    return { rows: [], rowCount: 0 };
  };
  const pool: PgPoolLike = {
    query,
    connect: async () => ({ query, release: () => void (released += 1) }),
  };
  return { pool, log, released: () => released };
}

describe("fromPool", () => {
  test("refuses a pool that cannot hand out one connection, instead of running without a transaction", () => {
    const pool = { query: async () => ({ rows: [] }) } as unknown as PgPoolLike;
    assert.throws(() => fromPool(pool), /connect/);
  });

  test("a transaction is BEGIN, the work, COMMIT, on one connection that is then released", async () => {
    const { pool, log, released } = fakePool();
    await fromPool(pool).transaction(async (client) => {
      await client.query("SELECT 1");
    });
    assert.deepEqual(
      log.map((entry) => entry.text),
      ["BEGIN", "SELECT 1", "COMMIT"],
    );
    assert.equal(released(), 1);
  });

  test("a failure rolls back, is rethrown as itself, and still releases the connection", async () => {
    const { pool, log, released } = fakePool((text) => text === "SELECT 2" || text === "ROLLBACK");
    await assert.rejects(
      fromPool(pool).transaction(async (client) => {
        await client.query("SELECT 2");
      }),
      /failed: SELECT 2/,
    );
    assert.deepEqual(
      log.map((entry) => entry.text),
      ["BEGIN", "SELECT 2", "ROLLBACK"],
    );
    assert.equal(released(), 1);
  });

  test("with timeouts, every transaction sets them first, scoped to the transaction", async () => {
    const { pool, log } = fakePool();
    await fromPool(pool, { statementTimeoutMs: 15_000, lockTimeoutMs: 10_000 }).transaction(async () => {});
    assert.equal(log[0].text, "BEGIN");
    assert.match(log[1].text, /set_config\('statement_timeout', \$1, true\), set_config\('lock_timeout', \$2, true\)/);
    assert.deepEqual(log[1].values, ["15000ms", "10000ms"]);
  });

  test("the last result of a multi-statement script is the one kept", async () => {
    const pool: PgPoolLike = {
      query: async () => [{ rows: [{ n: 1 }], rowCount: 1 }, { rows: [], rowCount: 0 }] as never,
      connect: async () => {
        throw new Error("unused");
      },
    };
    assert.deepEqual(await fromPool(pool).query("a; b"), { rows: [], rowCount: 0 });
  });
});

test("placeholders counts from where it is told", () => {
  assert.equal(placeholders(2, 3), "$2, $3, $4");
  assert.equal(placeholders(1, 0), "");
});
