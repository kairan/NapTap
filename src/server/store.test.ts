import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, test } from "vitest";
import { postgresImplementations, type StoreImplementation } from "./postgres-test.ts";
import { createStore, filePersistence, memoryPersistence } from "./store.ts";
import { hashSignInCode } from "./tokens.ts";

const directory = mkdtempSync(join(tmpdir(), "naptap-store-"));
let files = 0;

const implementations: StoreImplementation[] = [
  { name: "memory", make: () => createStore(memoryPersistence()) },
  { name: "file", make: () => createStore(filePersistence(join(directory, `store-${files++}.json`))) },
  ...(await postgresImplementations()),
];

const session = (id = "s-consume", expiresAt = 99_999_999_999) => ({ tokenHash: id, expiresAt });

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

    test("a sign-in code works once, only for its own email, and creates its session atomically", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.accountForEmail("c@d.co");
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 2_000);
      assert.deepEqual(await store.consumeLoginCode("c@d.co", "123456", 1_000, 5, 300_000, session("s-wrong")), {
        kind: "invalid",
      });
      assert.ok((await store.accountForSession("s-wrong", 1_000)) === null);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "123456", 1_000, 5, 300_000, session("s-right")), {
        kind: "ok",
        account,
      });
      assert.deepEqual(await store.accountForSession("s-right", 1_000), account);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "123456", 1_000, 5, 300_000, session("s-again")), {
        kind: "invalid",
      });
      assert.ok((await store.accountForSession("s-again", 1_000)) === null);
    });

    test("5 wrong codes lock the account for 5 minutes, then allow another round of 5 tries", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      const lockoutMs = 5 * 60_000;
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "482910"), 20 * 60_000, "v1");

      // 4 wrong guesses stay invalid, not locked yet.
      for (let i = 0; i < 4; i += 1) {
        assert.deepEqual(await store.consumeLoginCode("a@b.co", "000000", 1_000 + i, 5, lockoutMs, session(`w${i}`)), {
          kind: "invalid",
        });
        assert.equal(await store.isLoginCodeLocked("a@b.co", 1_000 + i), false);
      }

      // 5th wrong guess triggers the 5-minute lock.
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "000000", 2_000, 5, lockoutMs, session("w4")), {
        kind: "locked",
      });
      assert.equal(await store.isLoginCodeLocked("a@b.co", 2_000), true);
      assert.equal(await store.isLoginCodeLocked("a@b.co", 2_000 + lockoutMs - 1), true);
      // Even the right code is refused while locked.
      assert.deepEqual(
        await store.consumeLoginCode("a@b.co", "482910", 2_000 + lockoutMs - 1, 5, lockoutMs, session("locked")),
        { kind: "locked" },
      );

      // After 5 minutes, the lock ends and the parent gets 5 fresh tries again on the live code.
      const afterFirstLock = 2_000 + lockoutMs;
      assert.equal(await store.isLoginCodeLocked("a@b.co", afterFirstLock), false);
      for (let i = 0; i < 4; i += 1) {
        assert.deepEqual(
          await store.consumeLoginCode("a@b.co", "111111", afterFirstLock + i, 5, lockoutMs, session(`w2-${i}`)),
          { kind: "invalid" },
        );
      }
      // 5th wrong guess in the second round locks for another 5 minutes.
      assert.deepEqual(
        await store.consumeLoginCode("a@b.co", "111111", afterFirstLock + 10, 5, lockoutMs, session("w2-4")),
        { kind: "locked" },
      );
      assert.equal(await store.isLoginCodeLocked("a@b.co", afterFirstLock + 10), true);

      // After the second 5-minute lock, the right code still works while within its lifetime.
      const afterSecondLock = afterFirstLock + 10 + lockoutMs;
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "482910", afterSecondLock, 5, lockoutMs, session("ok")), {
        kind: "ok",
        account,
      });
      assert.equal(await store.consentVersion(account.id), "v1");
    });

    test("guessing on an account with no live code does not lock it", async () => {
      const store = make();
      await store.accountForEmail("a@b.co");
      for (let i = 0; i < 6; i += 1) {
        assert.deepEqual(await store.consumeLoginCode("a@b.co", "000000", 1_000 + i, 5, 300_000, session(`n${i}`)), {
          kind: "invalid",
        });
      }
      assert.equal(await store.isLoginCodeLocked("a@b.co", 2_000), false);
    });

    test("an account has no consent until a sign-in code that carries it is used", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      assert.ok(await store.consentVersion(account.id) === null);
      assert.ok(await store.consentVersion("no-such-account") === null);
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "111111"), 5_000, "v1");
      assert.ok(await store.consentVersion(account.id) === null);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "111111", 1_000, 5, 300_000, session("s1")), {
        kind: "ok",
        account,
      });
      assert.equal(await store.consentVersion(account.id), "v1");
    });

    test("a code with no consent, an expired one, or an unknown one leaves the consent alone", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "111111"), 2_000, "v1");
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "111111", 2_000, 5, 300_000, session("s1")), {
        kind: "invalid",
      });
      assert.deepEqual(await store.consumeLoginCode("unknown@b.co", "111111", 1_000, 5, 300_000, session("s2")), {
        kind: "invalid",
      });
      assert.ok(await store.consentVersion(account.id) === null);
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "222222"), 5_000, "v1");
      await store.consumeLoginCode("a@b.co", "222222", 1_000, 5, 300_000, session("s3"));
      // A later sign-in without a consent does not take the consent back.
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "333333"), 5_000);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "333333", 1_500, 5, 300_000, session("s4")), {
        kind: "ok",
        account,
      });
      assert.equal(await store.consentVersion(account.id), "v1");
    });

    test("a newer consent replaces the older one", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "111111"), 5_000, "v1");
      await store.consumeLoginCode("a@b.co", "111111", 1_000, 5, 300_000, session("s1"));
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "222222"), 5_000, "v2");
      await store.consumeLoginCode("a@b.co", "222222", 2_000, 5, 300_000, session("s2"));
      assert.equal(await store.consentVersion(account.id), "v2");
    });

    test("deleting the account takes its consent with it", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "111111"), 5_000, "v1");
      await store.consumeLoginCode("a@b.co", "111111", 1_000, 5, 300_000, session("s1"));
      await store.deleteAccount(account.id);
      assert.ok(await store.consentVersion(account.id) === null);
      // The same address starts again with nothing agreed.
      const again = await store.accountForEmail("a@b.co");
      assert.ok(await store.consentVersion(again.id) === null);
    });

    test("an expired sign-in code is refused", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 2_000);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "123456", 2_000, 5, 300_000, session("s1")), {
        kind: "invalid",
      });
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
    test.skipIf(name === "postgres (pg-mem)")("code requests are limited per email", async () => {
      const store = make();
      assert.equal(await store.claimCodeRequest("a@b.co", 1_000, 30_000), true);
      assert.equal(await store.claimCodeRequest("a@b.co", 20_000, 30_000), false);
      assert.equal(await store.claimCodeRequest("c@d.co", 20_000, 30_000), true);
      assert.equal(await store.claimCodeRequest("a@b.co", 31_000, 30_000), true);
    });

    test.skipIf(name === "postgres (pg-mem)")("a released claim can be made again at once, and a window runs again after it", async () => {
      const store = make();
      assert.equal(await store.claimCodeRequest("a@b.co", 1_000, 30_000), true);
      await store.releaseCodeRequest("A@b.co");
      assert.equal(await store.claimCodeRequest("a@b.co", 2_000, 30_000), true);
      assert.equal(await store.claimCodeRequest("a@b.co", 3_000, 30_000), false);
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

    test("a deleted sign-in code is gone, and the others stay", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      const h1 = hashSignInCode(account.id, "111111");
      const h2 = hashSignInCode(account.id, "222222");
      await store.saveSignInCode(account.id, h1, 9_000);
      await store.saveSignInCode(account.id, h2, 9_000);
      await store.deleteSignInCode(h1);
      await store.deleteSignInCode("missing");
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "111111", 1_000, 5, 300_000, session("s1")), {
        kind: "invalid",
      });
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "222222", 1_000, 5, 300_000, session("s2")), {
        kind: "ok",
        account,
      });
    });

    test("deleteOtherSignInCodes drops older codes for the same account while keeping the newest and other accounts", async () => {
      const store = make();
      const a = await store.accountForEmail("a@b.co");
      const b = await store.accountForEmail("b@b.co");
      const oldHash = hashSignInCode(a.id, "111111");
      const newHash = hashSignInCode(a.id, "222222");
      const otherHash = hashSignInCode(b.id, "333333");
      await store.saveSignInCode(a.id, oldHash, 9_000);
      await store.saveSignInCode(a.id, newHash, 9_000);
      await store.saveSignInCode(b.id, otherHash, 9_000);
      await store.deleteOtherSignInCodes(a.id, newHash);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "111111", 1_000, 5, 300_000, session("s1")), {
        kind: "invalid",
      });
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "222222", 1_000, 5, 300_000, session("s2")), {
        kind: "ok",
        account: a,
      });
      assert.deepEqual(await store.consumeLoginCode("b@b.co", "333333", 1_000, 5, 300_000, session("s3")), {
        kind: "ok",
        account: b,
      });
    });

    test("claimVerifyAttempt caps one network within its window without affecting another network", async () => {
      const store = make();
      const limits = { ipWindowMs: 60_000, ipMax: 2 };
      assert.equal(await store.claimVerifyAttempt("ip-a", 1_000, limits), true);
      assert.equal(await store.claimVerifyAttempt("ip-a", 2_000, limits), true);
      assert.equal(await store.claimVerifyAttempt("ip-a", 3_000, limits), false);
      assert.equal(await store.claimVerifyAttempt("ip-b", 3_000, limits), true);
      assert.equal(await store.claimVerifyAttempt("ip-a", 61_000, limits), true);
    });

    test.skipIf(name === "postgres (pg-mem)")("the cooldown does not tell Ana@B.co from ana@b.co", async () => {
      const store = make();
      assert.equal(await store.claimCodeRequest("Ana@B.co", 1_000, 30_000), true);
      assert.equal(await store.claimCodeRequest("ana@b.co", 2_000, 30_000), false);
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
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "123456"), 9_000);
      await store.createSession(account.id, "s", 9_000);
      await store.claimCodeRequest("a@b.co", 1_000, 30_000);

      await store.deleteAccount(account.id);

      assert.ok((await store.getBackup(account.id)) === null);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "123456", 1_000, 5, 300_000, session("s1")), {
        kind: "invalid",
      });
      assert.ok((await store.accountForSession("s", 1_000)) === null);
      // Nothing about the address is kept, the cooldown row included.
      assert.equal(await store.claimCodeRequest("a@b.co", 2_000, 30_000), true);
      assert.equal((await store.getBackup(other.id))?.body, "two");
      const again = await store.accountForEmail("a@b.co");
      assert.notEqual(again.id, account.id);
    });

    test("cleanupExpired removes expired tokens and sessions and leaves live ones", async () => {
      const store = make();
      const account = await store.accountForEmail("a@b.co");
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "111111"), 2_000);
      await store.createSession(account.id, "s", 2_000);
      await store.saveSignInCode(account.id, hashSignInCode(account.id, "222222"), 9_000);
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
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "111111", 1_000, 5, 300_000, session("s3")), {
        kind: "invalid",
      });
      assert.ok((await store.accountForSession("s", 1_000)) === null);
      assert.deepEqual(await store.consumeLoginCode("a@b.co", "222222", 1_000, 5, 300_000, session("s4")), {
        kind: "ok",
        account,
      });
      assert.deepEqual(await store.accountForSession("s2", 1_000), account);
    });

    test("the cleanup removes an address whose code was never used, and nothing that is in use", async () => {
      const store = make();
      const now = Date.now();
      const later = now + 2 * 60 * 60_000;
      const live = later + 60_000;
      // Someone typed this address; the code expired unused.
      const stranger = await store.accountForEmail("stranger@x.co");
      await store.saveSignInCode(stranger.id, hashSignInCode(stranger.id, "111111"), now + 1_000, "v1");
      // The code is still good: the owner may be about to enter it.
      const waiting = await store.accountForEmail("waiting@x.co");
      await store.saveSignInCode(waiting.id, hashSignInCode(waiting.id, "222222"), live, "v1");
      // Used the code once: consent on record, no session left. Kept until the parent deletes it.
      const consented = await store.accountForEmail("consented@x.co");
      await store.saveSignInCode(consented.id, hashSignInCode(consented.id, "333333"), live, "v1");
      await store.consumeLoginCode("consented@x.co", "333333", now, 5, 300_000, {
        tokenHash: "consented-session",
        expiresAt: now + 1_000,
      });
      // Accounts from before consent was recorded: kept while they hold a session, a copy or an inbox.
      const sessionAccount = await store.accountForEmail("session@x.co");
      await store.createSession(sessionAccount.id, "session-hash", live);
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
        ["session@x.co", sessionAccount],
        ["backup@x.co", backup],
        ["posting@x.co", posting],
      ] as const) {
        assert.equal((await store.accountForEmail(email)).id, kept.id, email);
      }
      assert.deepEqual(await store.consumeLoginCode("waiting@x.co", "222222", later, 5, 300_000, session("s-wait")), {
        kind: "ok",
        account: waiting,
      });
      assert.equal((await store.accountForEmail("stranger@x.co")).id === stranger.id, false);
    });

    test("an address whose code was never used is gone, and so is its (expired) token", async () => {
      const store = make();
      const later = Date.now() + 2 * 60 * 60_000;
      const stranger = await store.accountForEmail("stranger@x.co");
      await store.saveSignInCode(stranger.id, hashSignInCode(stranger.id, "111111"), later - 1_000, "v1");
      const counts = await store.cleanupExpired(later);
      assert.equal(counts.tokens, 1);
      assert.equal(counts.accounts, 1);
      assert.deepEqual(await store.consumeLoginCode("stranger@x.co", "111111", later - 2_000, 5, 300_000, session("s1")), {
        kind: "invalid",
      });
      assert.deepEqual(await store.putBackup(stranger.id, 0, "h", "{}", later), { ok: false, noAccount: true });
    });

    test.skipIf(name === "postgres (pg-mem)")("an old cooldown row does not outlive the cleanup, a fresh one stays", async () => {
      const store = make();
      await store.claimCodeRequest("old@b.co", 1_000, 30_000);
      await store.claimCodeRequest("new@b.co", 3_590_000, 30_000);
      await store.cleanupExpired(3_601_000);
      assert.equal(await store.claimCodeRequest("old@b.co", 3_601_001, 30_000), true);
      assert.equal(await store.claimCodeRequest("new@b.co", 3_601_001, 30_000), false);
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

test("hashSignInCode binds the code to the account id and uses HMAC when a pepper is set", () => {
  const plainA = hashSignInCode("acc-a", "482910", "");
  const plainB = hashSignInCode("acc-b", "482910", "");
  const pepperedA = hashSignInCode("acc-a", "482910", "pepper-1");
  const pepperedA2 = hashSignInCode("acc-a", "482910", "pepper-2");
  assert.notEqual(plainA, plainB);
  assert.notEqual(plainA, pepperedA);
  assert.notEqual(pepperedA, pepperedA2);
});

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
