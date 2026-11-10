// @vitest-environment node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, test } from "vitest";
import { postgresImplementations, type StoreImplementation } from "./postgres-test.ts";
import { createStore, filePersistence, memoryPersistence } from "./store.ts";

const directory = mkdtempSync(join(tmpdir(), "naptap-store-"));
let files = 0;

const implementations: StoreImplementation[] = [
  { name: "memory", make: () => createStore(memoryPersistence()) },
  { name: "file", make: () => createStore(filePersistence(join(directory, `store-${files++}.json`))) },
  ...(await postgresImplementations()),
];

for (const { name, make, reset } of implementations) {
  describe(`${name} store`, () => {
    beforeEach(async () => {
      await reset?.();
    });

    test("one account per email", async () => {
      const store = make();
      const first = await store.accountForEmail("a@b.co");
      const again = await store.accountForEmail("a@b.co");
      const other = await store.accountForEmail("c@d.co");
      assert.equal(first.id, again.id);
      assert.notEqual(first.id, other.id);
    });

    test("a login token works once", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "hash", 2_000);
      assert.deepEqual(await store.consumeLoginToken("hash", 1_000), account);
      assert.ok((await store.consumeLoginToken("hash", 1_000)) === null);
    });

    test("an account has no consent until a login token that carries it is used", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      assert.ok(await store.consentVersion(account.id) === null);
      assert.ok(await store.consentVersion("no-such-account") === null);
      await store.saveLoginToken(account.id, "with", 5_000, "v1");
      assert.ok(await store.consentVersion(account.id) === null);
      assert.deepEqual(await store.consumeLoginToken("with", 1_000), account);
      assert.equal(await store.consentVersion(account.id), "v1");
    });

    test("a token with no consent, an expired one, or an unknown one leaves the consent alone", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "expired", 2_000, "v1");
      assert.ok((await store.consumeLoginToken("expired", 2_000)) === null);
      assert.ok((await store.consumeLoginToken("unknown", 1_000)) === null);
      assert.ok(await store.consentVersion(account.id) === null);
      await store.saveLoginToken(account.id, "agreed", 5_000, "v1");
      await store.consumeLoginToken("agreed", 1_000);
      // A later sign-in without a consent (an old link) does not take the consent back.
      await store.saveLoginToken(account.id, "plain", 5_000);
      assert.deepEqual(await store.consumeLoginToken("plain", 1_500), account);
      assert.equal(await store.consentVersion(account.id), "v1");
    });

    test("a newer consent replaces the older one", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "one", 5_000, "v1");
      await store.consumeLoginToken("one", 1_000);
      await store.saveLoginToken(account.id, "two", 5_000, "v2");
      await store.consumeLoginToken("two", 2_000);
      assert.equal(await store.consentVersion(account.id), "v2");
    });

    test("deleting the account takes its consent with it", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "one", 5_000, "v1");
      await store.consumeLoginToken("one", 1_000);
      await store.deleteAccount(account.id);
      assert.ok(await store.consentVersion(account.id) === null);
      // The same address starts again with nothing agreed.
      const again = await store.accountForEmail("a@b.co");
      assert.ok(await store.consentVersion(again.id) === null);
    });

    test("an expired login token is refused and used up", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "hash", 2_000);
      assert.ok((await store.consumeLoginToken("hash", 2_000)) === null);
      assert.ok((await store.consumeLoginToken("hash", 1_000)) === null);
    });

    test("a session finds its account until it expires or ends", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.createSession(account.id, "s1", 5_000);
      await store.createSession(account.id, "s2", 5_000);
      assert.deepEqual(await store.accountForSession("s1", 1_000), account);
      assert.ok((await store.accountForSession("s1", 5_000)) === null);
      await store.deleteSession("s2");
      assert.ok((await store.accountForSession("s2", 1_000)) === null);
      assert.ok((await store.accountForSession("missing", 1_000)) === null);
    });

    // pg-mem ignores the WHERE of ON CONFLICT DO UPDATE, so the atomic claim cannot be tried on
    // it; the real-Postgres layer (and postgres-real.test.ts) runs this and the race.
    test.skipIf(name === "postgres (pg-mem)")("link requests are limited per email", async () => {
      const store = make();
      assert.equal(await store.claimLinkRequest("a@b.co", 1_000, 30_000), true);
      assert.equal(await store.claimLinkRequest("a@b.co", 20_000, 30_000), false);
      assert.equal(await store.claimLinkRequest("c@d.co", 20_000, 30_000), true);
      assert.equal(await store.claimLinkRequest("a@b.co", 31_000, 30_000), true);
    });

    test.skipIf(name === "postgres (pg-mem)")("a released claim can be made again at once, and a window runs again after it", async () => {
      const store = make();
      assert.equal(await store.claimLinkRequest("a@b.co", 1_000, 30_000), true);
      await store.releaseLinkRequest("A@b.co");
      assert.equal(await store.claimLinkRequest("a@b.co", 2_000, 30_000), true);
      assert.equal(await store.claimLinkRequest("a@b.co", 3_000, 30_000), false);
    });

    test("outcome counts add up per day, name and outcome, read by day range, and drop by day", async () => {
      const store = make();
      await store.countOutcome("2026-11-02", "backup.put", "409");
      await store.countOutcome("2026-11-03", "signin.request", "sent");
      await store.countOutcome("2026-11-03", "signin.request", "sent");
      await store.countOutcome("2026-11-03", "backup.put", "500");
      await store.countOutcome("2026-11-04", "signin.request", "sent");
      assert.deepEqual(await store.outcomeCounts("2026-11-03", "2026-11-03"), [
        { day: "2026-11-03", name: "backup.put", outcome: "500", count: 1 },
        { day: "2026-11-03", name: "signin.request", outcome: "sent", count: 2 },
      ]);
      await store.dropOutcomeCounts("2026-11-03");
      assert.deepEqual(
        (await store.outcomeCounts("2026-01-01", "2026-12-31")).map((row) => row.day),
        ["2026-11-03", "2026-11-03", "2026-11-04"],
      );
    });

    describe("sign-in send limits", () => {
      const HOUR = 3_600_000;
      const limits = { ipWindowMs: 60_000, ipMax: 2, hourMax: 4, dayMax: 6 };

      test("one address of the network is limited, others are not", async () => {
        const store = make();
        assert.equal(await store.claimSignInAttempt("ip-a", 1_000, limits), "ok");
        assert.equal(await store.claimSignInAttempt("ip-a", 2_000, limits), "ok");
        assert.equal(await store.claimSignInAttempt("ip-a", 3_000, limits), "ip");
        assert.equal(await store.claimSignInAttempt("ip-b", 3_000, limits), "ok");
      });

      test("a refused attempt is not recorded, so asking again does not extend the wait", async () => {
        const store = make();
        await store.claimSignInAttempt("ip-a", 1_000, limits);
        await store.claimSignInAttempt("ip-a", 2_000, limits);
        assert.equal(await store.claimSignInAttempt("ip-a", 30_000, limits), "ip");
        assert.equal(await store.claimSignInAttempt("ip-a", 59_000, limits), "ip");
        // The first stamp is a full window old; the refused ones left nothing behind.
        assert.equal(await store.claimSignInAttempt("ip-a", 61_000, limits), "ok");
        assert.equal(await store.claimSignInAttempt("ip-a", 61_500, limits), "ip");
        assert.equal(await store.claimSignInAttempt("ip-a", 121_000, limits), "ok");
      });

      test("the hourly cap stops every address at once, and lifts after the hour", async () => {
        const store = make();
        for (let i = 0; i < 4; i += 1) {
          assert.equal(await store.claimSignInAttempt(`ip-${i}`, 1_000 + i, limits), "ok");
        }
        assert.equal(await store.claimSignInAttempt("ip-new", 5_000, limits), "global");
        assert.equal(await store.claimSignInAttempt("ip-new", HOUR + 999, limits), "global");
        assert.equal(await store.claimSignInAttempt("ip-new", HOUR + 1_000, limits), "ok");
      });

      test("the daily cap holds across hours, and lifts after the day", async () => {
        const store = make();
        for (let i = 0; i < 4; i += 1) await store.claimSignInAttempt(`a-${i}`, 1_000, limits);
        for (let i = 0; i < 2; i += 1) {
          assert.equal(await store.claimSignInAttempt(`b-${i}`, 2 * HOUR, limits), "ok");
        }
        assert.equal(await store.claimSignInAttempt("c", 3 * HOUR, limits), "global");
        assert.equal(await store.claimSignInAttempt("c", 24 * HOUR + 999, limits), "global");
        assert.equal(await store.claimSignInAttempt("c", 24 * HOUR + 1_000, limits), "ok");
      });

      test("a released attempt frees its slot, and only one of two with the same stamp", async () => {
        const store = make();
        await store.claimSignInAttempt("ip-a", 1_000, limits);
        await store.claimSignInAttempt("ip-a", 1_000, limits);
        assert.equal(await store.claimSignInAttempt("ip-a", 2_000, limits), "ip");
        await store.releaseSignInAttempt("ip-a", 1_000);
        assert.equal(await store.claimSignInAttempt("ip-a", 2_000, limits), "ok");
        assert.equal(await store.claimSignInAttempt("ip-a", 2_001, limits), "ip");
        // Nothing to release is not an error.
        await store.releaseSignInAttempt("ip-zzz", 1_000);
      });

      test("a refused attempt does not count against the caps", async () => {
        const store = make();
        await store.claimSignInAttempt("ip-a", 1_000, limits);
        await store.claimSignInAttempt("ip-a", 1_001, limits);
        for (let i = 0; i < 10; i += 1) await store.claimSignInAttempt("ip-a", 2_000 + i, limits);
        // Two allowed so far, so two more fit under the hourly cap of 4.
        assert.equal(await store.claimSignInAttempt("ip-b", 3_000, limits), "ok");
        assert.equal(await store.claimSignInAttempt("ip-c", 3_001, limits), "ok");
        assert.equal(await store.claimSignInAttempt("ip-d", 3_002, limits), "global");
      });
    });

    test("a deleted login token is gone, and the others stay", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "t1", 9_000);
      await store.saveLoginToken(account.id, "t2", 9_000);
      await store.deleteLoginToken("t1");
      await store.deleteLoginToken("missing");
      assert.ok((await store.consumeLoginToken("t1", 1_000)) === null);
      assert.deepEqual(await store.consumeLoginToken("t2", 1_000), account);
    });

    test.skipIf(name === "postgres (pg-mem)")("the cooldown does not tell Ana@B.co from ana@b.co", async () => {
      const store = make();
      assert.equal(await store.claimLinkRequest("Ana@B.co", 1_000, 30_000), true);
      assert.equal(await store.claimLinkRequest("ana@b.co", 2_000, 30_000), false);
    });

    test("the first upload is version 1 from base 0", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      assert.ok((await store.getBackup(account.id)) === null);
      assert.deepEqual(await store.putBackup(account.id, 0, "h1", "{}", 1_000), {
        ok: true,
        version: 1,
      });
      const backup = await store.getBackup(account.id);
      assert.equal(backup?.version, 1);
      assert.equal(backup?.bodyHash, "h1");
      assert.equal(backup?.body, "{}");
    });

    test("an upload from the current version moves it forward", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.putBackup(account.id, 0, "h1", "one", 1_000);
      assert.deepEqual(await store.putBackup(account.id, 1, "h2", "two", 2_000), {
        ok: true,
        version: 2,
      });
    });

    test("a repeat of the stored body succeeds without a new version", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.putBackup(account.id, 0, "h1", "one", 1_000);
      assert.deepEqual(await store.putBackup(account.id, 0, "h1", "one", 2_000), {
        ok: true,
        version: 1,
      });
      assert.equal((await store.getBackup(account.id))?.version, 1);
    });

    test("an upload from an old version is a conflict and stores nothing", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.putBackup(account.id, 0, "h1", "one", 1_000);
      await store.putBackup(account.id, 1, "h2", "two", 2_000);
      const result = await store.putBackup(account.id, 1, "h3", "three", 3_000);
      assert.equal(result.ok, false);
      if (!result.ok && "version" in result) {
        assert.equal(result.version, 2);
        assert.equal(result.backup?.bodyHash, "h2");
      }
      assert.equal((await store.getBackup(account.id))?.body, "two");
    });

    test("claiming a version on an account with no backup is a conflict", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      const result = await store.putBackup(account.id, 4, "h1", "one", 1_000);
      assert.deepEqual(result, { ok: false, version: 0, backup: null });
    });

    test("two uploads from the same base: one wins, one conflicts", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      const [a, b] = await Promise.all([
        store.putBackup(account.id, 0, "ha", "a", 1_000),
        store.putBackup(account.id, 0, "hb", "b", 1_000),
      ]);
      assert.deepEqual([a.ok, b.ok], [true, false]);
    });

    test("deleting the account removes everything about it", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      const other = await store.accountForEmail("c@d.co");
      await store.putBackup(account.id, 0, "h1", "one", 1_000);
      await store.putBackup(other.id, 0, "h2", "two", 1_000);
      await store.saveLoginToken(account.id, "t", 9_000);
      await store.createSession(account.id, "s", 9_000);
      await store.claimLinkRequest("a@b.co", 1_000, 30_000);

      await store.deleteAccount(account.id);

      assert.ok((await store.getBackup(account.id)) === null);
      assert.ok((await store.consumeLoginToken("t", 1_000)) === null);
      assert.ok((await store.accountForSession("s", 1_000)) === null);
      // Nothing about the address is kept, the cooldown row included.
      assert.equal(await store.claimLinkRequest("a@b.co", 2_000, 30_000), true);
      assert.equal((await store.getBackup(other.id))?.body, "two");
      const again = await store.accountForEmail("a@b.co");
      assert.notEqual(again.id, account.id);
    });

    test("cleanupExpired removes expired tokens and sessions and leaves live ones", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveLoginToken(account.id, "t", 2_000);
      await store.createSession(account.id, "s", 2_000);
      await store.saveLoginToken(account.id, "t2", 9_000);
      await store.createSession(account.id, "s2", 9_000);
      assert.deepEqual(await store.cleanupExpired(2_000), {
        tokens: 1,
        sessions: 1,
        inboxItems: 0,
        tombstones: 0,
        linkRequests: 0,
        expiredNotices: 0,
        accounts: 0,
      });
      assert.ok((await store.consumeLoginToken("t", 1_000)) === null);
      assert.ok((await store.accountForSession("s", 1_000)) === null);
      assert.deepEqual(await store.consumeLoginToken("t2", 1_000), account);
      assert.deepEqual(await store.accountForSession("s2", 1_000), account);
    });

    test("the cleanup removes an address whose link was never opened, and nothing that is in use", async () => {
      const store = make();
      const now = Date.now();
      const later = now + 2 * 60 * 60_000;
      const live = later + 60_000;
      // Someone typed this address; the link expired unopened.
      const stranger = await store.accountForEmail("stranger@x.co");
      await store.saveLoginToken(stranger.id, "stranger-token", now + 1_000, "v1");
      // The link is still good: the owner may be about to open it.
      const waiting = await store.accountForEmail("waiting@x.co");
      await store.saveLoginToken(waiting.id, "waiting-token", live, "v1");
      // Opened the link once: consent on record, no session left. Kept until the parent deletes it.
      const consented = await store.accountForEmail("consented@x.co");
      await store.saveLoginToken(consented.id, "consented-token", live, "v1");
      await store.consumeLoginToken("consented-token", now);
      // Accounts from before consent was recorded: kept while they hold a session, a copy or an inbox.
      const session = await store.accountForEmail("session@x.co");
      await store.createSession(session.id, "session-hash", live);
      const backup = await store.accountForEmail("backup@x.co");
      await store.putBackup(backup.id, 0, "h", "{}", now);
      const posting = await store.accountForEmail("posting@x.co");
      await store.postInbox(posting.id, [{ id: "a", entry: { id: "a", kind: "diaper", at: "2026-10-24T13:30:00.000Z", condition: "wet", note: "" } }], now);

      // Just made: the grace keeps it, so the request that made it can still save its token.
      assert.equal((await store.cleanupExpired(now)).accounts, 0);
      assert.equal((await store.accountForEmail("stranger@x.co")).id, stranger.id);

      const counts = await store.cleanupExpired(later);
      assert.equal(counts.accounts, 1);
      for (const [email, kept] of [
        ["waiting@x.co", waiting],
        ["consented@x.co", consented],
        ["session@x.co", session],
        ["backup@x.co", backup],
        ["posting@x.co", posting],
      ] as const) {
        assert.equal((await store.accountForEmail(email)).id, kept.id, email);
      }
      assert.deepEqual(await store.consumeLoginToken("waiting-token", later), waiting);
      assert.equal((await store.accountForEmail("stranger@x.co")).id === stranger.id, false);
    });

    test("an address whose link was never opened is gone, and so is its (expired) token", async () => {
      const store = make();
      const later = Date.now() + 2 * 60 * 60_000;
      const stranger = await store.accountForEmail("stranger@x.co");
      await store.saveLoginToken(stranger.id, "t", later - 1_000, "v1");
      const counts = await store.cleanupExpired(later);
      assert.equal(counts.tokens, 1);
      assert.equal(counts.accounts, 1);
      assert.ok((await store.consumeLoginToken("t", later - 2_000)) === null);
      assert.deepEqual(await store.putBackup(stranger.id, 0, "h", "{}", later), { ok: false, noAccount: true });
    });

    test.skipIf(name === "postgres (pg-mem)")("an old cooldown row does not outlive the cleanup, a fresh one stays", async () => {
      const store = make();
      await store.claimLinkRequest("old@b.co", 1_000, 30_000);
      await store.claimLinkRequest("new@b.co", 3_590_000, 30_000);
      await store.cleanupExpired(3_601_000);
      assert.equal(await store.claimLinkRequest("old@b.co", 3_601_001, 30_000), true);
      assert.equal(await store.claimLinkRequest("new@b.co", 3_601_001, 30_000), false);
    });

    test("an upload that was in flight when the account was deleted stores nothing", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.deleteAccount(account.id);
      assert.deepEqual(await store.putBackup(account.id, 0, "h", "{}", 1_000), {
        ok: false,
        noAccount: true,
      });
      assert.ok((await store.getBackup(account.id)) === null);
    });
  });
}

test("the file store keeps its data between instances", async () => {
  const path = join(directory, "shared.json");
  const first = createStore(filePersistence(path));
  const account = await first.accountForEmail("a@b.co");
  await first.putBackup(account.id, 0, "h1", "one", 1_000);
  const second = createStore(filePersistence(path));
  assert.equal((await second.getBackup(account.id))?.body, "one");
  rmSync(directory, { recursive: true, force: true });
});

test("a file store that cannot be read is an error, never an empty store that gets saved over it", async () => {
  const own = mkdtempSync(join(tmpdir(), "naptap-store-damaged-"));
  const path = join(own, "damaged.json");
  writeFileSync(path, "{not json");
  const store = createStore(filePersistence(path));
  await assert.rejects(store.accountForEmail("a@b.co"));
  assert.equal(readFileSync(path, "utf8"), "{not json");
  assert.ok((await createStore(filePersistence(join(own, "missing.json"))).getBackup("x")) === null);
  rmSync(own, { recursive: true, force: true });
});
