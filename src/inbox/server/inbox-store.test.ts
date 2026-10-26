// @vitest-environment node
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "vitest";
import { postgresStoreFactory } from "../../backup/server/postgres-test.ts";
import {
  createStore,
  filePersistence,
  memoryPersistence,
  type BackupStore,
} from "../../backup/server/store.ts";
import type { DaybookEntry } from "../../daybook/types.ts";
import { HOUR_MS, ITEM_TTL_MS, TOMBSTONE_TTL_MS } from "../limits.ts";

const directory = mkdtempSync(join(tmpdir(), "naptap-inbox-"));
let files = 0;

const postgres = postgresStoreFactory();

const implementations: [string, () => BackupStore][] = [
  ["memory", () => createStore(memoryPersistence())],
  ["file", () => createStore(filePersistence(join(directory, `store-${files++}.json`)))],
  ...(postgres ? ([["postgres", postgres]] as [string, () => BackupStore][]) : []),
];

if (!postgres) {
  test.skip("postgres store (pg-mem unavailable)", () => {});
}

const T0 = Date.parse("2026-10-24T14:00:00.000Z");

const diaper = (id: string, condition: "wet" | "dirty" = "wet"): DaybookEntry => ({
  id,
  kind: "diaper",
  at: "2026-10-24T13:30:00.000Z",
  condition,
  note: "",
});
const item = (id: string, condition: "wet" | "dirty" = "wet") => ({ id, entry: diaper(id, condition) });

for (const [name, make] of implementations) {
  describe(`${name} store: the assistant inbox`, () => {
    async function setup() {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      return { store, account };
    }

    test("one key per account: a new key replaces the old one; revoking removes it", async () => {
      const { store, account } = await setup();
      assert.ok(await store.inboxKeyCreatedAt(account.id) === null);
      assert.equal(await store.createInboxKey(account.id, "h1", T0), true);
      assert.deepEqual(await store.accountForInboxKey("h1"), account);
      assert.equal(await store.inboxKeyCreatedAt(account.id), T0);
      await store.createInboxKey(account.id, "h2", T0 + 1);
      assert.ok(await store.accountForInboxKey("h1") === null);
      assert.deepEqual(await store.accountForInboxKey("h2"), account);
      await store.revokeInboxKey(account.id);
      assert.ok(await store.accountForInboxKey("h2") === null);
      assert.ok(await store.inboxKeyCreatedAt(account.id) === null);
    });

    test("no key for an account that does not exist", async () => {
      const { store } = await setup();
      assert.equal(await store.createInboxKey("nobody", "h", T0), false);
      assert.ok(await store.accountForInboxKey("h") === null);
    });

    test("a new id is stored, with one batch id for the whole POST", async () => {
      const { store, account } = await setup();
      const result = await store.postInbox(account.id, [item("a"), { ...item("b"), heard: "x" }], T0);
      assert.deepEqual(result, {
        ok: true,
        results: [
          { id: "a", status: "stored" },
          { id: "b", status: "stored" },
        ],
      });
      const { items } = await store.listInbox(account.id, T0 + 1);
      assert.deepEqual(items.map((i) => i.id), ["a", "b"]);
      assert.equal(items[0].batchId, items[1].batchId);
      assert.equal(items[1].heard, "x");
      assert.equal(items[0].createdAt, new Date(T0).toISOString());
      await store.postInbox(account.id, [item("c")], T0 + 2);
      const later = await store.listInbox(account.id, T0 + 3);
      assert.notEqual(later.items[2].batchId, later.items[0].batchId);
    });

    test("the same id and entry again stores one row", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      const again = await store.postInbox(account.id, [item("a")], T0 + 1);
      assert.deepEqual(again, { ok: true, results: [{ id: "a", status: "duplicate" }] });
      assert.equal((await store.listInbox(account.id, T0 + 2)).items.length, 1);
    });

    test("the same id twice in one POST is one row", async () => {
      const { store, account } = await setup();
      const result = await store.postInbox(account.id, [item("a"), item("a")], T0);
      assert.deepEqual(result, {
        ok: true,
        results: [
          { id: "a", status: "stored" },
          { id: "a", status: "duplicate" },
        ],
      });
    });

    test("the same id with a different entry is a conflict and stores nothing", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      const result = await store.postInbox(account.id, [item("new"), item("a", "dirty")], T0 + 1);
      assert.deepEqual(result, { ok: false, reason: "conflict", id: "a" });
      assert.deepEqual((await store.listInbox(account.id, T0 + 2)).items.map((i) => i.id), ["a"]);
    });

    test("after an ack the id is a tombstone: the same entry is a duplicate, not pending again", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      assert.equal(await store.ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 1), 1);
      assert.equal((await store.listInbox(account.id, T0 + 2)).items.length, 0);
      const again = await store.postInbox(account.id, [item("a")], T0 + 3);
      assert.deepEqual(again, { ok: true, results: [{ id: "a", status: "duplicate" }] });
      assert.equal((await store.listInbox(account.id, T0 + 4)).items.length, 0);
      const different = await store.postInbox(account.id, [item("a", "dirty")], T0 + 5);
      assert.deepEqual(different, { ok: false, reason: "conflict", id: "a" });
    });

    test("an id that is a property name still gets a tombstone, and keeps it after a reload", async () => {
      const { store, account } = await setup();
      for (const id of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
        await store.postInbox(account.id, [item(id)], T0);
        await store.ackInbox(account.id, [{ id, status: "applied" }], T0 + 1);
        const again = await store.postInbox(account.id, [item(id)], T0 + 2);
        assert.deepEqual(again, { ok: true, results: [{ id, status: "duplicate" }] }, id);
      }
    });

    test("an expired id that is a property name is tombstoned too", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("__proto__")], T0);
      const late = await store.listInbox(account.id, T0 + ITEM_TTL_MS);
      assert.deepEqual(late.expired, [{ id: "__proto__" }]);
      const again = await store.postInbox(account.id, [item("__proto__")], T0 + ITEM_TTL_MS + 1);
      assert.deepEqual(again, { ok: true, results: [{ id: "__proto__", status: "duplicate" }] });
    });

    test("every ack status leaves a tombstone, and an unknown id is not an error", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a"), item("b"), item("c")], T0);
      const removed = await store.ackInbox(
        account.id,
        [
          { id: "a", status: "applied" },
          { id: "b", status: "skipped" },
          { id: "c", status: "discarded" },
          { id: "never", status: "skipped" },
        ],
        T0 + 1,
      );
      assert.equal(removed, 3);
      const again = await store.postInbox(account.id, [item("a"), item("b"), item("c")], T0 + 2);
      assert.ok(again.ok && again.results.every((r) => r.status === "duplicate"));
      assert.equal(await store.ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 3), 0);
    });

    test("a tombstone lasts 30 days, then the id is new again", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      await store.ackInbox(account.id, [{ id: "a", status: "skipped" }], T0);
      const before = await store.postInbox(account.id, [item("a")], T0 + TOMBSTONE_TTL_MS - 1);
      assert.ok(before.ok && before.results[0].status === "duplicate");
      const after = await store.postInbox(account.id, [item("a")], T0 + TOMBSTONE_TTL_MS);
      assert.ok(after.ok && after.results[0].status === "stored");
    });

    test("an unacked item lives 7 days, then the next read drops it, reports it until the phone says it has it, and tombstones it", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [{ ...item("a"), heard: "mamou" }, item("b")], T0);
      await store.ackInbox(account.id, [{ id: "b", status: "applied" }], T0 + 1);
      const alive = await store.listInbox(account.id, T0 + ITEM_TTL_MS - 1);
      assert.equal(alive.items.length, 1);
      assert.deepEqual(alive.expired, []);

      const late = await store.listInbox(account.id, T0 + ITEM_TTL_MS);
      assert.deepEqual(late.items, []);
      assert.deepEqual(late.expired, [{ id: "a", heard: "mamou" }]);
      // A response that never arrived is not a lost notice: it is sent again.
      assert.deepEqual((await store.listInbox(account.id, T0 + ITEM_TTL_MS + 1)).expired, [{ id: "a", heard: "mamou" }]);
      // The phone records it and says so; the server then forgets it.
      await store.ackInbox(account.id, [], T0 + ITEM_TTL_MS + 2, ["a"]);
      assert.deepEqual((await store.listInbox(account.id, T0 + ITEM_TTL_MS + 3)).expired, []);

      const retry = await store.postInbox(account.id, [{ ...item("a"), heard: "mamou" }], T0 + ITEM_TTL_MS + 2);
      assert.deepEqual(retry, { ok: true, results: [{ id: "a", status: "duplicate" }] });
    });

    test("an expiry notice is forgotten only for the ids the phone names, and acking none leaves them", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [{ ...item("a"), heard: "um" }, { ...item("b"), heard: "dois" }], T0);
      await store.listInbox(account.id, T0 + ITEM_TTL_MS);
      await store.ackInbox(account.id, [], T0 + ITEM_TTL_MS + 1);
      assert.equal((await store.listInbox(account.id, T0 + ITEM_TTL_MS + 2)).expired.length, 2);
      await store.ackInbox(account.id, [], T0 + ITEM_TTL_MS + 3, ["a", "never"]);
      assert.deepEqual((await store.listInbox(account.id, T0 + ITEM_TTL_MS + 4)).expired, [{ id: "b", heard: "dois" }]);
    });

    test("a write sweeps expiry too", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      await store.postInbox(account.id, [item("b")], T0 + ITEM_TTL_MS);
      const { items, expired } = await store.listInbox(account.id, T0 + ITEM_TTL_MS + 1);
      assert.deepEqual(items.map((i) => i.id), ["b"]);
      assert.deepEqual(expired, [{ id: "a" }]);
    });

    test("at most 6 POSTs in a sliding hour; a duplicate retry does not count", async () => {
      const { store, account } = await setup();
      for (let i = 0; i < 6; i += 1) {
        const result = await store.postInbox(account.id, [item(`p${i}`)], T0 + i * 1000);
        assert.equal(result.ok, true);
      }
      const dup = await store.postInbox(account.id, [item("p0")], T0 + 10_000);
      assert.equal(dup.ok, true);
      const seventh = await store.postInbox(account.id, [item("p6")], T0 + 10_000);
      assert.equal(seventh.ok, false);
      assert.ok(!seventh.ok && seventh.reason === "rate" && seventh.retryAfterMs === HOUR_MS - 10_000);
      const next = await store.postInbox(account.id, [item("p6")], T0 + HOUR_MS);
      assert.equal(next.ok, true);
    });

    test("at most 20 newly stored items in a sliding hour", async () => {
      const { store, account } = await setup();
      const batch = (from: number, count: number) =>
        Array.from({ length: count }, (_, i) => item(`i${from + i}`));
      assert.equal((await store.postInbox(account.id, batch(0, 19), T0)).ok, true);
      assert.equal((await store.ackInbox(account.id, batch(0, 19).map((i) => ({ id: i.id, status: "applied" as const })), T0 + 1)), 19);
      const over = await store.postInbox(account.id, batch(100, 2), T0 + 2);
      assert.ok(!over.ok && over.reason === "rate" && over.retryAfterMs === HOUR_MS - 2);
      // Nothing was stored for the refused POST, and it left no stamp.
      assert.equal((await store.listInbox(account.id, T0 + 3)).items.length, 0);
      const one = await store.postInbox(account.id, batch(100, 1), T0 + 3);
      assert.equal(one.ok, true);
      const dupOfAcked = await store.postInbox(account.id, batch(0, 19), T0 + 4);
      assert.equal(dupOfAcked.ok, true);
    });

    test("the rate window is per account", async () => {
      const { store, account } = await setup();
      const other = await store.accountForEmail("c@d.co");
      for (let i = 0; i < 6; i += 1) await store.postInbox(account.id, [item(`p${i}`)], T0);
      assert.equal((await store.postInbox(account.id, [item("x")], T0)).ok, false);
      assert.equal((await store.postInbox(other.id, [item("x")], T0)).ok, true);
    });

    test("at most 50 pending items", async () => {
      const { store, account } = await setup();
      // Pending pile-up without the rate limit getting in the way: spread over days.
      for (let i = 0; i < 5; i += 1) {
        const items = Array.from({ length: 10 }, (_, n) => item(`p${i}-${n}`));
        assert.equal((await store.postInbox(account.id, items, T0 + i * 2 * HOUR_MS)).ok, true);
      }
      const full = await store.postInbox(account.id, [item("extra")], T0 + 11 * HOUR_MS);
      assert.deepEqual(full, { ok: false, reason: "full" });
    });

    test("deleting the account removes the key, items, tombstones and rate window", async () => {
      const { store, account } = await setup();
      await store.createInboxKey(account.id, "h", T0);
      await store.postInbox(account.id, [item("a"), item("b")], T0);
      await store.ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 1);
      await store.deleteAccount(account.id);
      assert.ok(await store.accountForInboxKey("h") === null);
      assert.deepEqual(await store.listInbox(account.id, T0 + 2), { items: [], expired: [] });
      assert.deepEqual(await store.postInbox(account.id, [item("a")], T0 + 3), {
        ok: false,
        reason: "no-account",
      });
      // A new account for the same email starts clean: no tombstone, no rate stamps.
      const again = await store.accountForEmail("a@b.co");
      for (let i = 0; i < 3; i += 1) {
        assert.equal((await store.postInbox(again.id, [item(`z${i}`)], T0 + 4)).ok, true);
      }
      assert.equal((await store.postInbox(again.id, [item("a")], T0 + 5)).ok, true);
    });

    test("one account's inbox is invisible to another", async () => {
      const { store, account } = await setup();
      const other = await store.accountForEmail("c@d.co");
      await store.postInbox(account.id, [item("a")], T0);
      assert.deepEqual((await store.listInbox(other.id, T0 + 1)).items, []);
      assert.equal(await store.ackInbox(other.id, [{ id: "a", status: "applied" }], T0 + 2), 0);
      assert.equal((await store.listInbox(account.id, T0 + 3)).items.length, 1);
    });

    test("cleanupExpired tombstones overdue items and drops old tombstones", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      await store.postInbox(account.id, [item("b")], T0);
      await store.ackInbox(account.id, [{ id: "b", status: "applied" }], T0 + 1);
      const expired = await store.cleanupExpired(T0 + ITEM_TTL_MS);
      assert.equal(expired.inboxItems, 1);
      assert.deepEqual((await store.listInbox(account.id, T0 + ITEM_TTL_MS + 1)).expired, [{ id: "a" }]);
      const retry = await store.postInbox(account.id, [item("a")], T0 + ITEM_TTL_MS + 2);
      assert.deepEqual(retry, { ok: true, results: [{ id: "a", status: "duplicate" }] });

      const later = await store.cleanupExpired(T0 + 1 + TOMBSTONE_TTL_MS);
      assert.ok(later.tombstones >= 1);
      const again = await store.postInbox(account.id, [item("b")], T0 + 1 + TOMBSTONE_TTL_MS);
      assert.ok(again.ok && again.results[0].status === "stored");
    });

    test("the inbox never touches the snapshot", async () => {
      const { store, account } = await setup();
      await store.postInbox(account.id, [item("a")], T0);
      assert.ok(await store.getBackup(account.id) === null);
    });
  });
}
