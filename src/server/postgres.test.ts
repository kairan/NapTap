import assert from "node:assert/strict";
import { beforeEach, describe, test } from "vitest";
import { HOUR_MS, ITEM_TTL_MS, TOMBSTONE_TTL_MS } from "../inbox/limits.ts";
import type { LogEntry } from "@/naptap/domain/types.ts";
import { createPostgresStore } from "./postgres.ts";
import { postgresImplementations } from "./postgres-test.ts";
import type { SqlClient, SqlExecutor } from "./sql.ts";
import { hashSignInCode } from "./tokens.ts";

// What the Postgres store sends, not only what it returns: a read must not write, a post
// writes the rows it adds, and the hot paths are one statement. Runs on pg-mem and, in CI, on a
// real server.

const T0 = Date.parse("2026-10-24T14:00:00.000Z");

const diaper = (id: string): LogEntry => ({
  id,
  kind: "diaper",
  at: "2026-10-24T13:30:00.000Z",
  condition: "wet",
  note: "",
});
const item = (id: string) => ({ id, entry: diaper(id) });

function recording(sql: SqlExecutor) {
  const log: string[] = [];
  const watch = (client: SqlClient): SqlClient => ({
    query: (text, values) => {
      log.push(text.replace(/\s+/g, " ").trim());
      return client.query(text, values);
    },
  });
  const watched: SqlExecutor = {
    query: (text, values) => watch(sql).query(text, values),
    transaction: (fn) => {
      log.push("BEGIN");
      return sql.transaction((client) => fn(watch(client)));
    },
    end: () => sql.end(),
  };
  return { sql: watched, log };
}

const writes = (log: string[]) => log.filter((text) => /^(INSERT|UPDATE|DELETE|BEGIN)/i.test(text));

const implementations = (await postgresImplementations()).filter(
  (implementation): implementation is typeof implementation & { executor: () => SqlExecutor } =>
    implementation.executor !== undefined,
);

for (const { name, executor, reset } of implementations) {
  describe(`${name}: the statements the store sends`, () => {
    beforeEach(async () => {
      await reset?.();
    });

    async function setup() {
      const spy = recording(executor());
      const store = createPostgresStore(spy.sql);
      const account = await store.accountForEmail("a@b.co");
      spy.log.length = 0;
      return { store, account, spy };
    }

    test("a signed-in request is one statement, with no transaction", async () => {
      const { store, account, spy } = await setup();
      await store.createSession(account.id, "s", T0 + 1_000);
      spy.log.length = 0;
      assert.deepEqual(await store.accountForSession("s", T0), account);
      assert.equal(spy.log.length, 1);
      assert.ok(spy.log[0].startsWith("SELECT"));
      assert.ok((await store.accountForSession("s", T0 + 1_000)) === null);
    });

    test("using a sign-in code locks signin_code_locks (not accounts), creates the session atomically, and works once", async () => {
      const { store, account, spy } = await setup();
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "482910"), T0 + 1_000);
      spy.log.length = 0;
      const session = { tokenHash: "s-code", expiresAt: T0 + 60_000 };
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "482910", T0, 5, 300_000, session), {
        kind: "ok",
        account,
      });
      assert.ok(spy.log[0] === "BEGIN");
      assert.ok(spy.log.every((sql) => !/FROM accounts .* FOR/i.test(sql)));
      assert.deepEqual(await store.accountForSession("s-code", T0), account);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "482910", T0, 5, 300_000, session), { kind: "invalid" });
    });

    test("a pull that finds nothing overdue writes nothing, however many tombstones there are", async () => {
      const { store, account, spy } = await setup();
      await store.postInbox(account.id, [item("a"), item("b")], T0);
      // One statement: 200 round trips to a real server took most of the test's time limit.
      const rows = Array.from({ length: 200 }, (_, i) => `($1, 't${i}', 'h', 'applied', $2)`);
      await spy.sql.query(
        `INSERT INTO inbox_tombstones (account_id, id, entry_hash, status, created_at) VALUES ${rows.join(", ")}`,
        [account.id, T0],
      );
      spy.log.length = 0;
      const listed = await store.listInbox(account.id, T0 + 1);
      assert.deepEqual(listed.items.map((pending) => pending.id), ["a", "b"]);
      assert.deepEqual(writes(spy.log), []);
      assert.equal(spy.log.length, 1);
    });

    test("a pull that finds an item overdue sweeps it and writes only that", async () => {
      const { store, account, spy } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      await store.postInbox(account.id, [item("b")], T0 + 2 * HOUR_MS);
      spy.log.length = 0;
      const at = T0 + ITEM_TTL_MS + 1;
      const listed = await store.listInbox(account.id, at);
      assert.deepEqual(listed.items.map((pending) => pending.id), ["b"]);
      assert.deepEqual(listed.expired, [{ id: "a" }]);
      const changes = spy.log.filter((text) => /^(INSERT|UPDATE|DELETE)/i.test(text));
      assert.deepEqual(
        changes.map((text) => text.split(" ").slice(0, 3).join(" ")),
        ["DELETE FROM inbox_items", "INSERT INTO inbox_tombstones", "INSERT INTO inbox_expired"],
      );
    });

    test("a post writes the rows it adds, however much the account already holds", async () => {
      const { store, account, spy } = await setup();
      for (let i = 0; i < 30; i += 1) {
        await store.postInbox(account.id, [item(`p${i}`)], T0 + i * 10 * 60_000);
      }
      spy.log.length = 0;
      const post = await store.postInbox(account.id, [item("new")], T0 + 6 * HOUR_MS);
      assert.equal(post.ok, true);
      const changes = spy.log.filter((text) => /^(INSERT|UPDATE|DELETE)/i.test(text));
      assert.deepEqual(
        changes.map((text) => text.split(" ").slice(0, 3).join(" ")),
        ["INSERT INTO inbox_items", "INSERT INTO inbox_rate"],
      );
    });

    test("an ack tombstones the ids it names and nothing else", async () => {
      const { store, account, spy } = await setup();
      await store.postInbox(account.id, [item("a"), item("b"), item("c")], T0);
      spy.log.length = 0;
      assert.equal(await store.ackInbox(account.id, [{ id: "b", status: "skipped" }], T0 + 1), 1);
      const changes = spy.log.filter((text) => /^(INSERT|UPDATE|DELETE)/i.test(text));
      assert.deepEqual(
        changes.map((text) => text.split(" ").slice(0, 3).join(" ")),
        ["DELETE FROM inbox_items", "INSERT INTO inbox_tombstones"],
      );
    });

    test("the cleanup keeps an expiry notice for the phone, and drops it only after 30 days", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      const overdue = T0 + ITEM_TTL_MS;
      const counts = await store.cleanupExpired(overdue);
      assert.equal(counts.inboxItems, 1);
      // The phone has not been back: it still gets the notice, and the item stays gone.
      const first = await store.listInbox(account.id, overdue + 1);
      assert.deepEqual(first.items, []);
      assert.deepEqual(first.expired, [{ id: "a" }]);
      // Another cleanup inside 30 days leaves it.
      await store.cleanupExpired(overdue + TOMBSTONE_TTL_MS - 1);
      assert.deepEqual((await store.listInbox(account.id, overdue + TOMBSTONE_TTL_MS - 1)).expired, [{ id: "a" }]);
      // Past 30 days an account that never came back has no `heard` text kept for it.
      const later = await store.cleanupExpired(overdue + TOMBSTONE_TTL_MS);
      assert.equal(later.expiredNotices, 1);
      assert.deepEqual((await store.listInbox(account.id, overdue + TOMBSTONE_TTL_MS)).expired, []);
    });

    test("the cleanup does not hold the account's rows while it works: an ack that follows is honoured", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a"), item("b")], T0);
      await store.cleanupExpired(T0 + HOUR_MS);
      assert.equal(await store.ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + HOUR_MS + 1), 1);
      assert.deepEqual((await store.listInbox(account.id, T0 + HOUR_MS + 2)).items.map((p) => p.id), ["b"]);
    });
  });
}
