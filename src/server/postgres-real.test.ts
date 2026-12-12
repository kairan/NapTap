import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, test, vi } from "vitest";
import { HOUR_MS, ITEM_TTL_MS } from "../inbox/limits.ts";
import type { LogEntry } from "@/naptap/domain/types.ts";
import { timeLimit } from "@/time-limit.mts";
import { runMigrations } from "./migrate.ts";
import { openRealPostgres } from "./postgres-test.ts";
import type { ServerStore } from "./store.ts";
import { hashSignInCode } from "./tokens.ts";

// What pg-mem cannot say: the races, the locks and the rollbacks. These run on a real Postgres
// (NAPTAP_TEST_DATABASE_URL; the CI job sets it) and are skipped, loudly, where there is none.
// The CI job also sets NAPTAP_REQUIRE_POSTGRES, which turns "none" into a failure.

const real = await openRealPostgres();
afterAll(() => real?.close());

const T0 = Date.parse("2026-10-24T14:00:00.000Z");

const diaper = (id: string): LogEntry => ({
  id,
  kind: "diaper",
  at: "2026-10-24T13:30:00.000Z",
  condition: "wet",
  note: "",
});
const item = (id: string) => ({ id, entry: diaper(id) });

// A shared CI runner is several times slower than a laptop, and the race tests do hundreds of
// round trips: the default 5 s is a flake, not a check.
describe.skipIf(!real)("postgres store on a real database", { timeout: timeLimit(60_000) }, () => {
  const db = real!;

  beforeEach(() => db.reset());

  test("parallel claimCodeRequest across separate stores: exactly one wins, and it claims again after the window", async () => {
    const stores = [db.store(), db.store(), db.store()];
    for (let round = 0; round < 5; round += 1) {
      const email = `p${round}@q.pt`;
      const results = await Promise.all(
        Array.from({ length: 12 }, (_, i) => stores[i % stores.length].claimCodeRequest(email, T0, 30_000)),
      );
      assert.equal(results.filter(Boolean).length, 1, `round ${round}`);
      assert.equal(await stores[0].claimCodeRequest(email, T0 + 29_999, 30_000), false);
      assert.equal(await stores[1].claimCodeRequest(email, T0 + 30_000, 30_000), true);
    }
  });

  test("parallel outcome counts from separate stores add up, none lost to a race on the first insert", async () => {
    const stores = [db.store(), db.store(), db.store()];
    await Promise.all(
      Array.from({ length: 30 }, (_, i) => stores[i % stores.length].countOutcome("2026-11-03", "backup.put", "500")),
    );
    assert.deepEqual(await stores[0].outcomeCounts("2026-11-03", "2026-11-03"), [
      { day: "2026-11-03", name: "backup.put", outcome: "500", count: 30 },
    ]);
  });

  test("parallel sign-in attempts never get past the per-network or the global cap", async () => {
    const stores = [db.store(), db.store(), db.store()];
    const limits = { ipWindowMs: 60_000, ipMax: 3, hourMax: 10, dayMax: 12 };
    // One network, many at once: exactly ipMax get through.
    const one = await Promise.all(
      Array.from({ length: 20 }, (_, i) => stores[i % stores.length].claimSignInAttempt("ip-a", T0, limits)),
    );
    assert.equal(one.filter((verdict) => verdict === "ok").length, 3);
    // Many networks at once: the hourly cap holds for all of them together (3 are spent already).
    const many = await Promise.all(
      Array.from({ length: 30 }, (_, i) => stores[i % stores.length].claimSignInAttempt(`ip-${i}`, T0 + 1, limits)),
    );
    assert.equal(many.filter((verdict) => verdict === "ok").length, 7);
    assert.equal((await db.sql.query("SELECT 1 FROM signin_attempts")).rows.length, 10);
  });

  test("the cleanup drops sign-in attempts older than a day, and keeps the rest", async () => {
    const store = db.store();
    const limits = { ipWindowMs: 60_000, ipMax: 3, hourMax: 10, dayMax: 12 };
    await store.claimSignInAttempt("old", T0, limits);
    await store.claimSignInAttempt("new", T0 + 24 * HOUR_MS - 1_000, limits);
    await store.cleanupExpired(T0 + 24 * HOUR_MS);
    const left = await db.sql.query<{ at: string }>("SELECT at FROM signin_attempts");
    assert.deepEqual(left.rows.map((row) => Number(row.at)), [T0 + 24 * HOUR_MS - 1_000]);
  });

  test("parallel verify attempts never get past the per-network cap and cleanup drops old ones", async () => {
    const stores = [db.store(), db.store(), db.store()];
    const limits = { ipWindowMs: HOUR_MS, ipMax: 4 };
    const results = await Promise.all(
      Array.from({ length: 16 }, (_, i) => stores[i % stores.length].claimVerifyAttempt("ip-v", T0, limits)),
    );
    assert.equal(results.filter(Boolean).length, 4);
    assert.equal(await stores[0].claimVerifyAttempt("ip-other", T0, limits), true);
    await stores[0].cleanupExpired(T0 + HOUR_MS);
    assert.equal((await db.sql.query("SELECT 1 FROM signin_verify_attempts")).rows.length, 0);
  });

  test("two uploads from the same base: exactly one wins, however they interleave", async () => {
    const stores = [db.store(), db.store()];
    const account = await stores[0].accountForEmail("a@b.co");
    for (let round = 0; round < 10; round += 1) {
      const [a, b] = await Promise.all([
        stores[0].putBackup(account.id, round, `a${round}`, `a${round}`, T0),
        stores[1].putBackup(account.id, round, `b${round}`, `b${round}`, T0),
      ]);
      assert.deepEqual([a.ok, b.ok].sort(), [false, true], `round ${round}`);
      const loser = a.ok ? b : a;
      assert.ok(!loser.ok && "backup" in loser && loser.backup !== null);
      assert.equal((await stores[0].getBackup(account.id))?.version, round + 1);
    }
  });

  // Accounts that each hold an item that is overdue at `at`, so a cleanup at `at` has real work.
  async function seedOverdue(store: ServerStore, ids: string[], tag: string, at: number) {
    for (const [index, id] of ids.entries()) {
      await store.postInbox(id, [item(`${tag}-${index}`)], at - ITEM_TTL_MS - 1);
    }
  }

  async function seedAccounts(store: ServerStore, count: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < count; i += 1) ids.push((await store.accountForEmail(`seed${i}@x.pt`)).id);
    return ids;
  }

  // The account under test holds an item that is overdue at `at` (so the cleanup sweeps THIS
  // account, under its lock) while a post or an ack for the same account arrives.
  test("cleanupExpired and a post on the same overdue account: nothing lost, nothing twice", async () => {
    const poster = db.store();
    const cleaner = db.store();
    const account = await poster.accountForEmail("c@d.pt");
    const seeds = await seedAccounts(poster, 40);
    for (let round = 0; round < 12; round += 1) {
      const at = T0 + ITEM_TTL_MS + 1_000 + round * HOUR_MS;
      const id = `r${round}`;
      await poster.postInbox(account.id, [item(`o${round}`)], at - ITEM_TTL_MS - 1);
      await seedOverdue(poster, seeds, `s${round}`, at);
      const cleanup = cleaner.cleanupExpired(at);
      await new Promise((resolve) => setTimeout(resolve, (round % 5) * 3));
      const post = await poster.postInbox(account.id, [item(id)], at);
      const counts = await cleanup;
      assert.equal(post.ok, true, `round ${round}: ${JSON.stringify(post)}`);
      assert.ok(counts.inboxItems >= seeds.length, `round ${round}: the cleanup did not do its work`);
      const listed = await poster.listInbox(account.id, at);
      assert.ok(
        listed.items.some((pending) => pending.id === id),
        `round ${round}: the acknowledged post ${id} is gone after a concurrent cleanup`,
      );
      assert.ok(!listed.items.some((pending) => pending.id === `o${round}`), `round ${round}: an overdue item is pending`);
      assert.equal(
        listed.expired.filter((notice) => notice.id === `o${round}`).length,
        1,
        `round ${round}: the expiry notice is missing or doubled`,
      );
      const tombstone = await db.sql.query("SELECT status FROM inbox_tombstones WHERE account_id = $1 AND id = $2", [
        account.id,
        `o${round}`,
      ]);
      assert.deepEqual(tombstone.rows, [{ status: "expired" }], `round ${round}`);
    }
  });

  // The cleanup's only overdue account is the one being posted to, so the post and the sweep
  // meet inside the same few milliseconds. The delay moves the post across the sweep.
  test("a post that lands during the sweep of its own account is neither lost nor doubled", async () => {
    const poster = db.store();
    const cleaner = db.store();
    const account = await poster.accountForEmail("c@d.pt");
    for (let round = 0; round < 40; round += 1) {
      const at = T0 + ITEM_TTL_MS + 1_000 + round * HOUR_MS;
      await poster.postInbox(account.id, [item(`o${round}`), item(`p${round}`)], at - ITEM_TTL_MS - 1);
      const cleanup = cleaner.cleanupExpired(at);
      await new Promise((resolve) => setTimeout(resolve, round % 14));
      const post = await poster.postInbox(account.id, [item(`r${round}`)], at);
      await cleanup;
      assert.equal(post.ok, true, `round ${round}: ${JSON.stringify(post)}`);
      const listed = await poster.listInbox(account.id, at);
      assert.ok(listed.items.some((pending) => pending.id === `r${round}`), `round ${round}: the post is gone`);
      for (const overdue of [`o${round}`, `p${round}`]) {
        assert.equal(
          listed.expired.filter((notice) => notice.id === overdue).length,
          1,
          `round ${round}: the notice for ${overdue} is missing or doubled`,
        );
      }
    }
  });

  test("cleanupExpired and an ack on the same overdue account: the ack stands, the notice is kept", async () => {
    const store = db.store();
    const cleaner = db.store();
    const account = await store.accountForEmail("c@d.pt");
    const seeds = await seedAccounts(store, 40);
    for (let round = 0; round < 8; round += 1) {
      const at = T0 + ITEM_TTL_MS + 1_000 + round * HOUR_MS;
      const id = `k${round}`;
      await store.postInbox(account.id, [item(`o${round}`)], at - ITEM_TTL_MS - 1);
      await store.postInbox(account.id, [item(id)], at - 1_000);
      await seedOverdue(store, seeds, `s${round}`, at);
      const cleanup = cleaner.cleanupExpired(at);
      await new Promise((resolve) => setTimeout(resolve, (round % 5) * 3));
      await store.ackInbox(account.id, [{ id, status: "discarded" }], at);
      await cleanup;
      const listed = await store.listInbox(account.id, at);
      assert.deepEqual(listed.items, [], `round ${round}: something is pending again`);
      assert.equal(listed.expired.filter((notice) => notice.id === `o${round}`).length, 1, `round ${round}`);
      const tombstone = await db.sql.query("SELECT status FROM inbox_tombstones WHERE account_id = $1 AND id = $2", [
        account.id,
        id,
      ]);
      assert.deepEqual(tombstone.rows, [{ status: "discarded" }], `round ${round}: the ack was undone`);
    }
  });

  test("a run of failing accounts does not starve the others, and the failure is reported", async () => {
    const store = db.store();
    const ids: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const account = await store.accountForEmail(`f${i}@x.pt`);
      ids.push(account.id);
      await store.postInbox(account.id, [item(`i${i}`)], T0);
    }
    // A trigger that refuses to tombstone for three of the accounts makes their sweep fail.
    await db.sql.query(`
      CREATE FUNCTION refuse_tombstone() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.id IN ('i0', 'i1', 'i2') THEN RAISE EXCEPTION 'refused'; END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER refuse BEFORE INSERT ON inbox_tombstones FOR EACH ROW EXECUTE FUNCTION refuse_tombstone();
    `);
    try {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      await assert.rejects(store.cleanupExpired(T0 + ITEM_TTL_MS + 1), /refused/);
      assert.ok(error.mock.calls.some((args) => String(args[0]).includes("3 account(s)")));
      error.mockRestore();
      const left = await db.sql.query("SELECT id FROM inbox_items ORDER BY id");
      assert.deepEqual(left.rows, [{ id: "i0" }, { id: "i1" }, { id: "i2" }]);
    } finally {
      await db.sql.query("DROP TRIGGER refuse ON inbox_tombstones");
      await db.sql.query("DROP FUNCTION refuse_tombstone()");
    }
  });

  test("postInbox and ackInbox on one account serialize, and the stored rows add up", async () => {
    const stores = [db.store(), db.store(), db.store()];
    const account = await stores[0].accountForEmail("c@d.pt");
    await stores[0].postInbox(account.id, [item("a"), item("b"), item("c")], T0);
    const [post, ack] = await Promise.all([
      stores[1].postInbox(account.id, [item("d")], T0 + 1),
      stores[2].ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 1),
    ]);
    assert.equal(post.ok, true);
    assert.equal(ack, 1);
    const listed = await stores[0].listInbox(account.id, T0 + 2);
    assert.deepEqual(listed.items.map((pending) => pending.id).sort(), ["b", "c", "d"]);
  });

  test("a double ack removes the item once and tombstones it once", async () => {
    const stores = [db.store(), db.store()];
    const account = await stores[0].accountForEmail("c@d.pt");
    await stores[0].postInbox(account.id, [item("a")], T0);
    const removed = await Promise.all([
      stores[0].ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 1),
      stores[1].ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 1),
    ]);
    assert.equal(removed[0] + removed[1], 1);
    assert.equal((await stores[0].listInbox(account.id, T0 + 2)).items.length, 0);
    const tombstones = await db.sql.query("SELECT status FROM inbox_tombstones WHERE account_id = $1", [account.id]);
    assert.deepEqual(tombstones.rows, [{ status: "applied" }]);
  });

  test("two sweeps of one account at once expire each item once", async () => {
    const stores = [db.store(), db.store(), db.store()];
    const account = await stores[0].accountForEmail("c@d.pt");
    await stores[0].postInbox(account.id, [item("a"), item("b")], T0);
    const at = T0 + ITEM_TTL_MS + 1;
    const lists = await Promise.all(stores.map((store) => store.listInbox(account.id, at)));
    for (const listed of lists) {
      assert.deepEqual(listed.items, []);
      assert.deepEqual(listed.expired.map((notice) => notice.id).sort(), ["a", "b"]);
    }
    const tombstones = await db.sql.query("SELECT id FROM inbox_tombstones WHERE account_id = $1", [account.id]);
    assert.equal(tombstones.rows.length, 2);
  });

  test("deleteAccount leaves no row in any table, link_requests and signin_code_locks included", async () => {
    const store = db.store();
    const account = await store.accountForEmail("gone@x.pt");
    await store.claimCodeRequest("gone@x.pt", T0, 30_000);
    await store.saveSignInCode(account.id, hashSignInCode(account.id, "482910"), T0 + 1_000);
    // Seed signin_code_locks via one wrong guess.
    await store.consumeLoginCode("gone@x.pt", "000000", T0, 5, 300_000, { tokenHash: "unused", expiresAt: T0 + 1_000 });
    await store.createSession(account.id, "s", T0 + 1_000);
    await store.putBackup(account.id, 0, "h", "{}", T0);
    await store.createInboxKey(account.id, "k", T0);
    await store.postInbox(account.id, [item("a"), item("b")], T0);
    await store.ackInbox(account.id, [{ id: "a", status: "applied" }], T0 + 1);
    await store.listInbox(account.id, T0 + ITEM_TTL_MS + 1);
    await store.postInbox(account.id, [item("c")], T0 + ITEM_TTL_MS + 2);
    // Every table that belongs to an account has something in it before the delete. The sign-in
    // and verify attempts are keyed by network and no account owns them: they go by age, not by
    // deletion. The outcome counts name no one either, and a reminder device has no account (ADR 0012).
    const accountRows = async () =>
      Object.entries(await db.rowCounts()).filter(
        ([table]) =>
          ![
            "signin_attempts",
            "signin_gate",
            "signin_verify_attempts",
            "signin_verify_gate",
            "outcome_counts",
            "reminder_devices",
            "reminder_notifications",
            "reminder_device_starts",
          ].includes(table),
      );
    for (const [table, count] of await accountRows()) assert.ok(count > 0, `${table} was not seeded`);

    await store.deleteAccount(account.id);

    assert.deepEqual(
      (await accountRows()).filter(([, count]) => count !== 0),
      [],
    );
  });

  test("a sign-in code is spent, consent recorded, and session created together; parallel uses win once", async () => {
    const stores = [db.store(), db.store(), db.store(), db.store()];
    for (let round = 0; round < 6; round += 1) {
      const email = `c${round}@x.pt`;
      const account = await stores[0].accountForEmail(email);
      await stores[0].saveSignInCode(account.id, hashSignInCode(account.id, "482910"), T0 + 60_000, "v1");
      const results = await Promise.all(
        stores.map((store, i) =>
          store.consumeLoginCode(email, "482910", T0, 5, 300_000, {
            tokenHash: `sess-${round}-${i}`,
            expiresAt: T0 + 60_000,
          }),
        ),
      );
      // Exactly one of the overlapping uses gets the account, the consent, and its session.
      assert.equal(results.filter((result) => result.kind === "ok").length, 1);
      assert.equal(await stores[1].consentVersion(account.id), "v1");
      const winner = results.findIndex((result) => result.kind === "ok");
      assert.deepEqual(await stores[0].accountForSession(`sess-${round}-${winner}`, T0), account);
      assert.equal((await db.sql.query("SELECT 1 FROM sessions WHERE account_id = $1", [account.id])).rows.length, 1);
    }
    // Expired: refused, and no consent or session recorded.
    const late = await stores[0].accountForEmail("late@x.pt");
    await stores[0].saveSignInCode(late.id, hashSignInCode(late.id, "482910"), T0 + 1_000, "v1");
    assert.deepEqual(
      await stores[0].consumeLoginCode("late@x.pt", "482910", T0 + 1_000, 5, 300_000, {
        tokenHash: "sess-late",
        expiresAt: T0 + 60_000,
      }),
      { kind: "invalid" },
    );
    assert.ok(await stores[0].consentVersion(late.id) === null);
    assert.ok((await stores[0].accountForSession("sess-late", T0 + 1_000)) === null);
  });

  test("parallel wrong sign-in codes never get past 5 tries before the 5-minute lock, then allow another round", async () => {
    const stores = [db.store(), db.store(), db.store(), db.store()];
    const lockoutMs = 5 * 60_000;
    const account = await stores[0].accountForEmail("guess@x.pt");
    await stores[0].saveSignInCode(account.id, hashSignInCode(account.id, "654321"), T0 + 15 * 60_000, "v1");

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        stores[i % stores.length].consumeLoginCode("guess@x.pt", "000000", T0, 5, lockoutMs, {
          tokenHash: `wrong-${i}`,
          expiresAt: T0 + 60_000,
        }),
      ),
    );
    // Under the lock row, the first 4 are invalid and the 5th through 12th are locked.
    assert.equal(results.filter((r) => r.kind === "invalid").length, 4);
    assert.equal(results.filter((r) => r.kind === "locked").length, 8);
    assert.equal(await stores[0].isLoginCodeLocked("guess@x.pt", T0), true);
    assert.equal(await stores[0].isLoginCodeLocked("guess@x.pt", T0 + lockoutMs - 1), true);
    assert.equal(await stores[0].isLoginCodeLocked("guess@x.pt", T0 + lockoutMs), false);

    // After 5 minutes the parent gets another round and the real code still works.
    assert.deepEqual(
      await stores[1].consumeLoginCode("guess@x.pt", "654321", T0 + lockoutMs, 5, lockoutMs, {
        tokenHash: "sess-after-lock",
        expiresAt: T0 + lockoutMs + 60_000,
      }),
      { kind: "ok", account },
    );
    assert.deepEqual(await stores[0].accountForSession("sess-after-lock", T0 + lockoutMs), account);
  });

  test("deleteOtherSignInCodes invalidates an older code once a newer code is saved", async () => {
    const store = db.store();
    const account = await store.accountForEmail("replace@x.pt");
    const firstHash = hashSignInCode(account.id, "111111");
    const secondHash = hashSignInCode(account.id, "222222");
    await store.saveSignInCode(account.id, firstHash, T0 + 60_000, "v1");
    await store.saveSignInCode(account.id, secondHash, T0 + 60_000, "v1");
    await store.deleteOtherSignInCodes(account.id, secondHash);
    assert.deepEqual(
      await store.consumeLoginCode("replace@x.pt", "111111", T0, 5, 300_000, {
        tokenHash: "s-old",
        expiresAt: T0 + 60_000,
      }),
      { kind: "invalid" },
    );
    assert.deepEqual(
      await store.consumeLoginCode("replace@x.pt", "222222", T0, 5, 300_000, {
        tokenHash: "s-new",
        expiresAt: T0 + 60_000,
      }),
      { kind: "ok", account },
    );
  });

  test("a wrong sign-in code guess does not wait on an open inbox/backup lock on accounts", async () => {
    const store = db.store();
    const account = await store.accountForEmail("nolock@x.pt");
    await store.saveSignInCode(account.id, hashSignInCode(account.id, "654321"), T0 + 60_000);
    let releaseAccountLock: () => void = () => undefined;
    let lockedAccounts: () => void = () => undefined;
    const accountLockHeld = new Promise<void>((resolve) => {
      lockedAccounts = resolve;
    });
    const blocker = db.sql.transaction(async (client) => {
      await client.query("SELECT id FROM accounts WHERE id = $1 FOR NO KEY UPDATE", [account.id]);
      lockedAccounts();
      await new Promise<void>((resolve) => {
        releaseAccountLock = resolve;
      });
    });
    await accountLockHeld;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        store.consumeLoginCode("nolock@x.pt", "000000", T0, 5, 300_000, {
          tokenHash: "s-blocked",
          expiresAt: T0 + 60_000,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("consumeLoginCode blocked on accounts lock")), 2_000);
        }),
      ]);
      assert.deepEqual(result, { kind: "invalid" });
    } finally {
      if (timer) clearTimeout(timer);
      releaseAccountLock();
      await blocker;
    }
  });

  test("consumeLoginCode with consent racing deleteAccount never deadlocks and leaves no orphan", async () => {
    const stores = [db.store(), db.store()];
    for (let round = 0; round < 8; round += 1) {
      const email = `race-${round}@x.pt`;
      const account = await stores[0].accountForEmail(email);
      await stores[0].saveSignInCode(account.id, hashSignInCode(account.id, "482910"), T0 + 60_000, "v1");
      const results = await Promise.allSettled([
        stores[0].consumeLoginCode(email, "482910", T0, 5, 300_000, {
          tokenHash: `race-sess-${round}`,
          expiresAt: T0 + 60_000,
        }),
        stores[1].deleteAccount(account.id),
      ]);
      for (const result of results) assert.equal(result.status, "fulfilled", JSON.stringify(result));
    }
    const after = await db.rowCounts();
    assert.deepEqual(
      Object.entries(after).filter(([, count]) => count !== 0),
      [],
    );
  });

  test("cleanupExpired keeps an active code lock and drops an expired one", async () => {
    const store = db.store();
    const lockoutMs = 5 * 60_000;
    const locked = await store.accountForEmail("locked@x.pt");
    const expired = await store.accountForEmail("expired@x.pt");
    await store.saveSignInCode(locked.id, hashSignInCode(locked.id, "111111"), T0 + 15 * 60_000, "v1");
    await store.saveSignInCode(expired.id, hashSignInCode(expired.id, "222222"), T0 + 15 * 60_000, "v1");
    for (let i = 0; i < 5; i += 1) {
      await store.consumeLoginCode("expired@x.pt", "000000", T0, 5, lockoutMs, {
        tokenHash: `e-${i}`,
        expiresAt: T0 + 60_000,
      });
      await store.consumeLoginCode("locked@x.pt", "000000", T0 + 60_000, 5, lockoutMs, {
        tokenHash: `l-${i}`,
        expiresAt: T0 + 120_000,
      });
    }
    await store.cleanupExpired(T0 + lockoutMs);
    const rows = await db.sql.query<{ account_id: string }>("SELECT account_id FROM signin_code_locks");
    assert.deepEqual(
      rows.rows.map((r) => r.account_id),
      [locked.id],
    );
    assert.equal(await store.isLoginCodeLocked("locked@x.pt", T0 + lockoutMs), true);
    assert.equal(await store.isLoginCodeLocked("expired@x.pt", T0 + lockoutMs), false);
  });

  test("deleteAccount racing an upload and a post leaves no orphan and no error", async () => {
    const stores = [db.store(), db.store(), db.store()];
    for (let round = 0; round < 8; round += 1) {
      const account = await stores[0].accountForEmail(`d${round}@x.pt`);
      const results = await Promise.allSettled([
        stores[0].putBackup(account.id, 0, "h", "{}", T0),
        stores[1].postInbox(account.id, [item(`i${round}`)], T0),
        stores[2].deleteAccount(account.id),
      ]);
      for (const result of results) assert.equal(result.status, "fulfilled", JSON.stringify(result));
    }
    const after = await db.rowCounts();
    assert.deepEqual(
      Object.entries(after).filter(([, count]) => count !== 0),
      [],
    );
  });

  test("the cooldown keeps a hash, not the address, and the cleanup drops it after an hour", async () => {
    const store = db.store();
    await store.claimCodeRequest("Ana@B.co", T0, 30_000);
    await store.claimCodeRequest("fresh@b.co", T0 + HOUR_MS - 1_000, 30_000);
    const stored = await db.sql.query<{ email_hash: string }>("SELECT email_hash FROM link_requests");
    assert.equal(stored.rows.length, 2);
    for (const row of stored.rows) assert.match(row.email_hash, /^[0-9a-f]{64}$/);
    const counts = await store.cleanupExpired(T0 + HOUR_MS);
    assert.equal(counts.linkRequests, 1);
    assert.equal((await db.sql.query("SELECT 1 FROM link_requests")).rows.length, 1);
  });

  test("the cleanup removes an address whose code was never used, and keeps every account that holds anything", async () => {
    const store = db.store();
    const later = Date.now() + 2 * HOUR_MS;
    const live = later + 60_000;
    const stranger = await store.accountForEmail("stranger@x.pt");
    await store.saveSignInCode(stranger.id, "stranger-token", later - 1, "v1");
    await store.claimCodeRequest("stranger@x.pt", later, 30_000);
    // Each of these would be an orphan without the one row that holds it up.
    const kept: string[] = [];
    const keep = async (email: string, hold: (id: string) => Promise<unknown>) => {
      const account = await store.accountForEmail(email);
      await hold(account.id);
      kept.push(email);
    };
    await keep("token@x.pt", (id) => store.saveSignInCode(id, "token", live));
    await keep("session@x.pt", (id) => store.createSession(id, "session", live));
    await keep("backup@x.pt", (id) => store.putBackup(id, 0, "h", "{}", later));
    await keep("key@x.pt", (id) => store.createInboxKey(id, "key", later));
    await keep("item@x.pt", (id) => store.postInbox(id, [item("a")], later));
    await keep("notice@x.pt", async (id) => {
      await store.postInbox(id, [item("b")], later - ITEM_TTL_MS - 1);
      await store.listInbox(id, later);
    });
    await keep("consented@x.pt", async (id) => {
      await store.saveSignInCode(id, hashSignInCode(id, "123456"), live, "v1");
      await store.consumeLoginCode("consented@x.pt", "123456", later, 5, 300_000, {
        tokenHash: "consented-session",
        expiresAt: later - 1,
      });
    });
    await store.accountForEmail("fresh@x.pt");

    // Just made accounts are inside the grace; the stranger's is not, an hour on.
    assert.equal((await store.cleanupExpired(Date.now())).accounts, 0);
    const counts = await store.cleanupExpired(later);
    assert.equal(counts.accounts, 2); // the stranger and "fresh", which had no token when the hour passed

    const emails = (await db.sql.query<{ email: string }>("SELECT email FROM accounts ORDER BY email")).rows.map(
      (row) => row.email,
    );
    assert.deepEqual(emails, kept.sort());
    // The cooldown row is not touched: the next stranger is still throttled.
    assert.equal((await db.sql.query("SELECT 1 FROM link_requests")).rows.length, 1);
    // Nothing of the stranger's is left behind.
    assert.equal((await db.sql.query("SELECT 1 FROM login_tokens WHERE token_hash = 'stranger-token'")).rows.length, 0);
  });

  test("two migrate runs at once apply a file once, and a file may hold ';' in a string and a function body", async () => {
    const directory = mkdtempSync(join(tmpdir(), "naptap-migrations-"));
    try {
      writeFileSync(
        join(directory, "001_probe.sql"),
        `-- a comment; with a semicolon
CREATE TABLE mig_probe (note TEXT NOT NULL);
INSERT INTO mig_probe VALUES ('a;b');
CREATE FUNCTION mig_probe_count() RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM mig_probe; $$;
`,
      );
      const lines: string[] = [];
      await Promise.all([
        runMigrations(db.sql, directory, (line) => lines.push(line)),
        runMigrations(db.sql, directory, (line) => lines.push(line)),
        runMigrations(db.sql, directory, (line) => lines.push(line)),
      ]);
      assert.deepEqual(lines.filter((line) => line.startsWith("applied")), ["applied 001_probe.sql"]);
      assert.equal(lines.filter((line) => line.startsWith("skip")).length, 2);
      assert.deepEqual((await db.sql.query("SELECT note, mig_probe_count() AS n FROM mig_probe")).rows, [
        { note: "a;b", n: "1" },
      ]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
      await db.sql.query("DROP TABLE IF EXISTS mig_probe");
      await db.sql.query("DROP FUNCTION IF EXISTS mig_probe_count()");
    }
  });

  test("a transaction that throws rolls back everything it did", async () => {
    await assert.rejects(
      db.sql.transaction(async (client) => {
        await client.query("INSERT INTO accounts (id, email) VALUES ('x', 'x@y.pt')");
        throw new Error("boom");
      }),
      /boom/,
    );
    assert.equal((await db.sql.query("SELECT 1 FROM accounts")).rows.length, 0);
  });

  test("a released sign-in attempt frees one slot, even when two share the stamp", async () => {
    const store = db.store();
    const limits = { ipWindowMs: 60_000, ipMax: 2, hourMax: 10, dayMax: 12 };
    assert.equal(await store.claimSignInAttempt("ip", T0, limits), "ok");
    assert.equal(await store.claimSignInAttempt("ip", T0, limits), "ok");
    assert.equal(await store.claimSignInAttempt("ip", T0, limits), "ip");
    await store.releaseSignInAttempt("ip", T0);
    assert.equal((await db.sql.query("SELECT 1 FROM signin_attempts")).rows.length, 1);
    assert.equal(await store.claimSignInAttempt("ip", T0, limits), "ok");
    // Nothing to give back: a no-op, not an error.
    await store.releaseSignInAttempt("other", T0);
    assert.equal((await db.sql.query("SELECT 1 FROM signin_attempts")).rows.length, 2);
  });

  test("a released code request lets the address ask again at once, and only that address", async () => {
    const store = db.store();
    assert.equal(await store.claimCodeRequest("a@b.co", T0, 30_000), true);
    assert.equal(await store.claimCodeRequest("c@d.co", T0, 30_000), true);
    await store.releaseCodeRequest("A@B.co ");
    assert.equal(await store.claimCodeRequest("a@b.co", T0 + 1, 30_000), true);
    assert.equal(await store.claimCodeRequest("c@d.co", T0 + 1, 30_000), false);
  });

  test("a deleted sign-in code cannot be used, and the others still can", async () => {
    const store = db.store();
    const account = await store.accountForEmail("t@x.pt");
    const unsent = hashSignInCode(account.id, "111111");
    const sent = hashSignInCode(account.id, "222222");
    await store.saveSignInCode(account.id, unsent, T0 + 60_000, "v1");
    await store.saveSignInCode(account.id, sent, T0 + 60_000, "v1");
    await store.deleteSignInCode(unsent);
    assert.deepEqual(
      await store.consumeLoginCode("t@x.pt", "111111", T0, 5, 300_000, { tokenHash: "s-1", expiresAt: T0 + 60_000 }),
      { kind: "invalid" },
    );
    assert.ok((await store.consentVersion(account.id)) === null);
    assert.deepEqual(
      await store.consumeLoginCode("t@x.pt", "222222", T0, 5, 300_000, { tokenHash: "s-2", expiresAt: T0 + 60_000 }),
      { kind: "ok", account },
    );
  });

  test("a session finds its account until it expires or is deleted", async () => {
    const stores = [db.store(), db.store()];
    const account = await stores[0].accountForEmail("s@x.pt");
    await stores[0].createSession(account.id, "s1", T0 + 1_000);
    await stores[0].createSession(account.id, "s2", T0 + 1_000);
    assert.deepEqual(await stores[1].accountForSession("s1", T0 + 999), account);
    assert.ok((await stores[1].accountForSession("s1", T0 + 1_000)) === null);
    assert.ok((await stores[1].accountForSession("unknown", T0)) === null);
    await stores[0].deleteSession("s1");
    assert.ok((await stores[1].accountForSession("s1", T0)) === null);
    assert.deepEqual(await stores[1].accountForSession("s2", T0), account);
  });

  test("dropOutcomeCounts drops the days before the one named, and keeps that day", async () => {
    const store = db.store();
    for (const day of ["2026-11-01", "2026-11-02", "2026-11-03"]) await store.countOutcome(day, "backup.put", "200");
    await store.dropOutcomeCounts("2026-11-02");
    assert.deepEqual(
      (await store.outcomeCounts("2026-10-01", "2026-12-01")).map((count) => count.day),
      ["2026-11-02", "2026-11-03"],
    );
  });

  test("an assistant key finds its account, a new key replaces the old, and a revoked key finds nothing", async () => {
    const store = db.store();
    const account = await store.accountForEmail("k@x.pt");
    assert.ok((await store.inboxKeyCreatedAt(account.id)) === null);
    assert.ok((await store.inboxKeyCreatedAt("no-such-account")) === null);
    assert.equal(await store.createInboxKey("no-such-account", "k0", T0), false);
    assert.equal(await store.createInboxKey(account.id, "k1", T0), true);
    assert.deepEqual(await store.accountForInboxKey("k1"), account);
    assert.equal(await store.inboxKeyCreatedAt(account.id), T0);
    assert.equal(await store.createInboxKey(account.id, "k2", T0 + 5), true);
    assert.ok((await store.accountForInboxKey("k1")) === null);
    assert.deepEqual(await store.accountForInboxKey("k2"), account);
    assert.equal(await store.inboxKeyCreatedAt(account.id), T0 + 5);
    await store.revokeInboxKey(account.id);
    assert.ok((await store.accountForInboxKey("k2")) === null);
    assert.ok((await store.inboxKeyCreatedAt(account.id)) === null);
  });

  const reminderPush = { endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "BKey", auth: "auth" };
  const reminder = (at: number, tag: string) => ({ at, title: "Remédio 💊", body: 'Lembrete "das" 20:00', tag });
  const pushFor = (device: string) => ({ ...reminderPush, endpoint: `${reminderPush.endpoint}-${device}` });

  test("parallel reminder sends from separate stores: each due notification goes out once", async () => {
    const stores = [db.store(), db.store(), db.store()];
    for (let device = 0; device < 10; device += 1) {
      const list = Array.from({ length: 20 }, (_, i) => reminder(T0 - i * 1_000, `t${i}`));
      await stores[0].putReminders(`dev-${device}`, pushFor(`dev-${device}`), list, T0 - HOUR_MS, 100);
    }
    const runs = await Promise.all(Array.from({ length: 9 }, (_, i) => stores[i % 3].claimDueReminders(T0, HOUR_MS, 1_000)));
    const claimed = runs.flat().map((due) => `${due.device}|${due.tag}`);
    assert.equal(claimed.length, 200);
    assert.equal(new Set(claimed).size, 200);
    const first = runs.flat()[0];
    assert.deepEqual(first.push, pushFor(first.device));
  });

  test("parallel claims in small batches from separate stores still send each notification once", async () => {
    const stores = [db.store(), db.store(), db.store()];
    const list = Array.from({ length: 60 }, (_, i) => reminder(T0 - i * 1_000, `t${i}`));
    await stores[0].putReminders("dev", reminderPush, list, T0 - HOUR_MS, 100);
    const claimed: string[] = [];
    await Promise.all(
      stores.map(async (store) => {
        for (;;) {
          const batch = await store.claimDueReminders(T0, HOUR_MS, 7);
          if (batch.length === 0) return;
          claimed.push(...batch.map((due) => due.tag));
        }
      }),
    );
    assert.equal(claimed.length, 60);
    assert.equal(new Set(claimed).size, 60);
  });

  test("a gone endpoint removes the device only while it still pushes there", async () => {
    const store = db.store();
    const rotated = { ...reminderPush, endpoint: "https://fcm.googleapis.com/fcm/send/new" };
    await store.putReminders("dev", rotated, [reminder(T0, "t")], T0 - 1, 100);
    await store.deleteReminderDevice("dev", reminderPush.endpoint);
    assert.equal((await store.claimDueReminders(T0, HOUR_MS, 10)).length, 1);
    await store.deleteReminderDevice("dev", rotated.endpoint);
    assert.equal((await db.sql.query("SELECT 1 FROM reminder_devices")).rows.length, 0);
  });

  test("a list sent while a run claims keeps what the run claimed as sent", async () => {
    const phone = db.store();
    const sender = db.store();
    for (let round = 0; round < 12; round += 1) {
      const device = `dev-${round}`;
      const at = T0 + round * HOUR_MS;
      const list = Array.from({ length: 50 }, (_, i) => reminder(at - i, `t${i}`));
      await phone.putReminders(device, reminderPush, list, at - HOUR_MS, 100);
      const claim = sender.claimDueReminders(at, HOUR_MS, 1_000);
      await new Promise((resolve) => setTimeout(resolve, (round % 4) * 2));
      await phone.putReminders(device, reminderPush, list, at, 100);
      const first = (await claim).filter((due) => due.device === device).length;
      const again = (await sender.claimDueReminders(at, HOUR_MS, 1_000)).filter((due) => due.device === device).length;
      assert.equal(first + again, 50, `round ${round}: ${first} then ${again}`);
    }
  });

  test("past the device cap a new device is refused; a deleted one frees its place; the prune removes quiet ones", async () => {
    const store = db.store();
    assert.equal(await store.putReminders("a", pushFor("a"), [reminder(T0, "x")], T0, 2), "ok");
    assert.equal(await store.putReminders("b", pushFor("b"), [], T0 + 1, 2), "ok");
    assert.equal(await store.putReminders("c", pushFor("c"), [], T0, 2), "full");
    await store.deleteReminderDevice("b");
    assert.equal(await store.putReminders("c", pushFor("c"), [], T0 + 30 * 24 * HOUR_MS, 2), "ok");
    assert.deepEqual(await store.pruneReminders(T0 + 30 * 24 * HOUR_MS), { devices: 1, notifications: 0 });
    assert.equal((await db.sql.query("SELECT 1 FROM reminder_notifications")).rows.length, 0);
  });

  test("a subscription moves to the device that sends it; a network starts only its share; a past new one is stored sent", async () => {
    const store = db.store();
    const home = { key: "net-home", max: 2 };
    assert.equal(await store.putReminders("a", reminderPush, [reminder(T0, "a")], T0 - 1, 10, home), "ok");
    assert.equal(await store.putReminders("b", reminderPush, [reminder(T0, "b"), reminder(T0 - 5, "late")], T0 - 1, 10, home), "ok");
    // "b" took "a"'s subscription: the same phone, so no second start.
    assert.equal(await store.putReminders("c", pushFor("c"), [], T0, 10, home), "ok");
    assert.equal(await store.putReminders("d", pushFor("d"), [], T0, 10, home), "busy");
    await store.deleteReminderDevice("c");
    assert.equal(await store.putReminders("c", pushFor("c"), [], T0, 10, home), "ok");
    assert.deepEqual(
      (await db.sql.query<{ id: string }>("SELECT id FROM reminder_devices ORDER BY id")).rows.map((row) => row.id),
      ["b", "c"],
    );
    assert.deepEqual((await store.claimDueReminders(T0, HOUR_MS, 10)).map((due) => `${due.device} ${due.tag}`), ["b b"]);
    await store.pruneReminders(T0 + 24 * HOUR_MS);
    assert.equal((await db.sql.query("SELECT 1 FROM reminder_device_starts")).rows.length, 0);
    assert.equal(await store.putReminders("d", pushFor("d"), [], T0 + 24 * HOUR_MS, 10, home), "ok");
  });

  test("two new devices sending one subscription at once: both are answered, one device is left", async () => {
    for (let round = 0; round < 8; round += 1) {
      const shared = pushFor(`shared-${round}`);
      const answers = await Promise.all(
        [db.store(), db.store()].map((store, i) => store.putReminders(`twin-${round}-${i}`, shared, [], T0, 100)),
      );
      assert.deepEqual(answers, ["ok", "ok"], `round ${round}`);
      const left = await db.sql.query("SELECT id FROM reminder_devices WHERE endpoint = $1", [shared.endpoint]);
      assert.equal(left.rows.length, 1, `round ${round}`);
    }
  });

  test("a list sent while the prune runs keeps its device", async () => {
    const phone = db.store();
    const sender = db.store();
    for (let round = 0; round < 12; round += 1) {
      const device = `quiet-${round}`;
      const start = T0 + round * 60 * 24 * HOUR_MS;
      const back = start + 30 * 24 * HOUR_MS;
      await phone.putReminders(device, pushFor(device), [], start, 100);
      await Promise.all([
        sender.pruneReminders(back),
        new Promise((resolve) => setTimeout(resolve, round % 3)).then(() =>
          phone.putReminders(device, pushFor(device), [reminder(back + HOUR_MS, "t")], back, 100),
        ),
      ]);
      const due = await sender.claimDueReminders(back + HOUR_MS, HOUR_MS, 10);
      assert.equal(due.filter((d) => d.device === device).length, 1, `round ${round}`);
    }
  });

  test("text with an emoji, a quote and a backslash round-trips through the inbox", async () => {
    const store = db.store();
    const account = await store.accountForEmail("a@b.co");
    const heard = 'ele "dormiu" \\ 😴 — 100%';
    await store.postInbox(account.id, [{ ...item("a"), heard }], T0);
    assert.equal((await store.listInbox(account.id, T0 + 1)).items[0].heard, heard);
  });
});
