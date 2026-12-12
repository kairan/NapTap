import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import { deleteAccountAction, requestSignInCode, verifySignInCode } from "./actions.ts";
import { CONSENT_VERSION } from "./consent.ts";
import {
  CODE_REQUEST_WINDOW_MS,
  SIGN_IN_CODE_LOCKOUT_MS,
  SIGN_IN_CODE_MAX_ATTEMPTS,
  SIGN_IN_CODE_TTL_MS,
  SIGN_IN_LIMITS,
  SIGN_IN_VERIFY_LIMITS,
  hashToken,
} from "../server/tokens.ts";
import { createStore, memoryPersistence, type ServerStore, type Persistence } from "../server/store.ts";

let persistence: Persistence;
let store: ServerStore;
let ipBucket = "203.0.113.7";
let canSend = true;
let throwOnSend = false;
let origin: string | null = "http://naptap.test";
let lastCode = "";
const sent: { email: string; code: string; privacyUrl: string }[] = [];

vi.mock("../server/index.ts", () => ({ getStore: () => store }));
vi.mock("../server/mailer.ts", () => ({
  getMailer: () => ({
    sendSignInCode: async (email: string, code: string, privacyUrl: string) => {
      lastCode = code;
      if (throwOnSend) throw new Error("mailer down");
      if (!canSend) return false;
      sent.push({ email, code, privacyUrl });
      return true;
    },
  }),
}));
let signedInAs: string | null = null;
let sessionEnded = false;
let installedCookies: string[] = [];
let throwOnInstallCookie = false;

vi.mock("../server/session.ts", () => ({
  currentAccount: async () => (signedInAs ? { id: signedInAs, email: "a@b.co", createdAt: "" } : null),
  endSession: async () => {
    sessionEnded = true;
  },
  installSessionCookie: async (token: string) => {
    if (throwOnInstallCookie) throw new Error("cookie store down");
    installedCookies.push(token);
  },
  publicOrigin: async () => origin,
  requestIpBucket: async () => ipBucket,
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "1");
  persistence = memoryPersistence();
  store = createStore(persistence);
  ipBucket = "203.0.113.7";
  sent.length = 0;
  canSend = true;
  throwOnSend = false;
  origin = "http://naptap.test";
  lastCode = "";
  signedInAs = null;
  sessionEnded = false;
  installedCookies = [];
  throwOnInstallCookie = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("a valid email gets a 6-digit code that signs into the account and includes the privacy URL", async () => {
  assert.deepEqual(await requestSignInCode("  A@B.co ", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].email, "a@b.co");
  assert.match(sent[0].code, /^\d{6}$/);
  assert.equal(sent[0].privacyUrl, "http://naptap.test/privacidade");

  // Formatting spaces or hyphens when entering the code still works.
  const spaced = `${sent[0].code.slice(0, 3)} ${sent[0].code.slice(3)}`;
  assert.deepEqual(await verifySignInCode("  A@B.co ", spaced), { ok: true });
  assert.equal(installedCookies.length, 1);
  // The session was stored atomically with consuming the code.
  assert.equal((await store.accountForSession(hashToken(installedCookies[0]), Date.now()))?.email, "a@b.co");
  // Single use: entering it again fails.
  assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: false, error: "invalid-code" });
});

describe("consent to the privacy note", () => {
  const refused = { ok: false, error: "consent-required" };

  test("a version the server does not have is refused before anything is stored or counted", async () => {
    for (const version of ["", "2020-01-01", "undefined"]) {
      assert.deepEqual(await requestSignInCode("a@b.co", version), refused);
    }
    assert.equal(sent.length, 0);
    const data = persistence.load();
    assert.deepEqual(data.accounts, {});
    assert.deepEqual(data.tokens, {});
    assert.deepEqual(data.linkRequests, {});
    assert.deepEqual(data.signInAttempts, []);
  });

  test("a refusal for consent does not depend on the address", async () => {
    assert.deepEqual(await requestSignInCode("nope", "old"), refused);
    assert.deepEqual(await requestSignInCode("a@b.co", "old"), refused);
  });

  test("the account records the consent when the code is used, not when it is asked for", async () => {
    await requestSignInCode("a@b.co", CONSENT_VERSION);
    const asked = Object.values(persistence.load().accounts);
    assert.equal(asked.length, 1);
    assert.equal(asked[0].consentVersion, undefined);
    assert.ok(await store.consentVersion(asked[0].id) === null);

    assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: true });
    assert.equal(await store.consentVersion(asked[0].id), CONSENT_VERSION);
    assert.ok(typeof persistence.load().accounts[asked[0].id].consentedAt === "string");
  });

  test("a code that was never used leaves its owner with no consent on record", async () => {
    await requestSignInCode("someone-else@b.co", CONSENT_VERSION);
    const [account] = Object.values(persistence.load().accounts);
    assert.ok(await store.consentVersion(account.id) === null);
  });
});

describe("verifying a sign-in code", () => {
  test("malformed codes and disabled flags are refused before touching the store", async () => {
    await requestSignInCode("a@b.co", CONSENT_VERSION);
    for (const bad of ["", "12345", "1234567", "abcdef", "12 34"]) {
      assert.deepEqual(await verifySignInCode("a@b.co", bad), { ok: false, error: "invalid-code" });
    }
    assert.deepEqual(await verifySignInCode("nope", sent[0].code), { ok: false, error: "invalid-code" });
    // Malformed inputs did not burn any of the 5 real guesses.
    assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: true });

    vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
    assert.deepEqual(await verifySignInCode("a@b.co", "123456"), { ok: false, error: "disabled" });
  });

  test("5 wrong codes lock for 5 minutes, refuse new code requests as locked, then allow 5 more tries", async () => {
    vi.useFakeTimers();
    const start = Date.parse("2026-12-12T10:00:00.000Z");
    vi.setSystemTime(start);

    assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
    const right = sent[0].code;
    const wrong = right === "000000" ? "111111" : "000000";

    // Lock near the end of the code's lifetime (t=14 min) so the code expires mid-lockout (t=15 min).
    const lockAt = start + SIGN_IN_CODE_TTL_MS - 60_000;
    vi.setSystemTime(lockAt);
    for (let i = 0; i < SIGN_IN_CODE_MAX_ATTEMPTS - 1; i += 1) {
      assert.deepEqual(await verifySignInCode("a@b.co", wrong), { ok: false, error: "invalid-code" });
    }
    assert.deepEqual(await verifySignInCode("a@b.co", wrong), { ok: false, error: "locked" });

    // Even after the code expires (t=16 min), requesting a new code during the lock answers locked
    // honestly instead of claiming an email was sent.
    vi.setSystemTime(start + SIGN_IN_CODE_TTL_MS + 60_000);
    assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: false, error: "locked" });
    assert.equal(sent.length, 1);
    assert.deepEqual(await verifySignInCode("a@b.co", right), { ok: false, error: "locked" });

    // Once the 5-minute lock expires, requesting a fresh code works immediately (no cooldown burned).
    vi.setSystemTime(lockAt + SIGN_IN_CODE_LOCKOUT_MS);
    assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
    assert.equal(sent.length, 2);
    assert.deepEqual(await verifySignInCode("a@b.co", sent[1].code), { ok: true });
    assert.equal(installedCookies.length, 1);

    const requestCounts = Object.fromEntries(
      (await store.outcomeCounts("2000-01-01", "2999-12-31"))
        .filter((row) => row.name === "signin.request")
        .map((row) => [row.outcome, row.count]),
    );
    assert.equal(requestCounts.locked, 1);
  });

  test("requesting a new code invalidates the older code once sent, but keeps it when the send fails", async () => {
    vi.useFakeTimers();
    const start = Date.parse("2026-12-12T10:00:00.000Z");
    vi.setSystemTime(start);

    assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
    const first = sent[0].code;

    // A failed send after cooldown does not revoke the code the parent already received.
    vi.setSystemTime(start + CODE_REQUEST_WINDOW_MS);
    canSend = false;
    assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
    canSend = true;

    // A successful new send replaces the old code.
    assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
    const second = sent[1].code;
    if (second !== first) {
      assert.deepEqual(await verifySignInCode("a@b.co", first), { ok: false, error: "invalid-code" });
    }
    assert.deepEqual(await verifySignInCode("a@b.co", second), { ok: true });
  });

  test("verify is capped per network without affecting another network", async () => {
    await requestSignInCode("a@b.co", CONSENT_VERSION);
    for (let i = 0; i < SIGN_IN_VERIFY_LIMITS.ipMax; i += 1) {
      await verifySignInCode(`nobody${i}@b.co`, "123456");
    }
    assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: false, error: "rate-limited" });
    // Another network is unaffected and the real code still works.
    ipBucket = "198.51.100.9";
    assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: true });
  });

  test("database error leaves code unspent for retry; cookie error after commit answers code-spent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await requestSignInCode("a@b.co", CONSENT_VERSION);

    vi.spyOn(store, "consumeLoginCode").mockRejectedValueOnce(new Error("db down"));
    assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: false, error: "unavailable" });

    // The code was not spent on db-error; now fail cookie installation after the atomic commit.
    throwOnInstallCookie = true;
    assert.deepEqual(await verifySignInCode("a@b.co", sent[0].code), { ok: false, error: "code-spent" });

    const counts = Object.fromEntries(
      (await store.outcomeCounts("2000-01-01", "2999-12-31"))
        .filter((row) => row.name === "signin.verify")
        .map((row) => [row.outcome, row.count]),
    );
    assert.deepEqual(counts, { "db-error": 1, "session-error": 1 });
  });
});

test("an invalid email, or a disabled flag, sends nothing", async () => {
  assert.deepEqual(await requestSignInCode("nope", CONSENT_VERSION), { ok: false, error: "invalid-email" });
  // Text Postgres cannot store is an invalid address, not a 500 on one store.
  assert.deepEqual(await requestSignInCode("a\u0000b@c.co", CONSENT_VERSION), { ok: false, error: "invalid-email" });
  assert.deepEqual(await requestSignInCode("a\ud800@c.co", CONSENT_VERSION), { ok: false, error: "invalid-email" });
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: false, error: "disabled" });
  assert.equal(sent.length, 0);
});

test("a second request within the window answers the same but sends nothing", async () => {
  await requestSignInCode("a@b.co", CONSENT_VERSION);
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("with no email sender the answer says so instead of claiming a code was sent", async () => {
  canSend = false;
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
});

test("a failed send frees the address, so the retry the screen asks for sends again", async () => {
  canSend = false;
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
  canSend = true;
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
  // The window is back in force once a code has really gone out.
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("the code of an email that was never sent does not work", async () => {
  canSend = false;
  await requestSignInCode("a@b.co", CONSENT_VERSION);
  assert.match(lastCode, /^\d{6}$/);
  assert.deepEqual(await verifySignInCode("a@b.co", lastCode), { ok: false, error: "invalid-code" });
});

test("a database failure after the claim frees the address too", async () => {
  const failing = vi.spyOn(store, "saveSignInCode").mockRejectedValueOnce(new Error("database down"));
  await assert.rejects(requestSignInCode("a@b.co", CONSENT_VERSION), /database down/);
  failing.mockRestore();
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("a failure while freeing the address does not hide the error that caused it", async () => {
  vi.spyOn(store, "accountForEmail").mockRejectedValueOnce(new Error("database down"));
  vi.spyOn(store, "releaseCodeRequest").mockRejectedValueOnce(new Error("also down"));
  await assert.rejects(requestSignInCode("a@b.co", CONSENT_VERSION), /database down/);
});

test("in production without NAPTAP_PUBLIC_URL nothing is sent, claimed or stored", async () => {
  origin = null;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("NAPTAP_PUBLIC_URL")));
  assert.equal(await store.claimCodeRequest("a@b.co", Date.now(), 30_000), true);
  warn.mockRestore();
});

test("a mailer that throws also frees the address, and the error still reaches the caller", async () => {
  canSend = false;
  throwOnSend = true;
  await assert.rejects(requestSignInCode("a@b.co", CONSENT_VERSION), /mailer down/);
  throwOnSend = false;
  canSend = true;
  assert.deepEqual(await requestSignInCode("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("deleting the account removes it and its copy, and ends the session", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.putBackup(account.id, 0, "h", "{}", Date.now());
  signedInAs = account.id;
  assert.deepEqual(await deleteAccountAction(), { ok: true });
  assert.ok((await store.getBackup(account.id)) === null);
  assert.equal(sessionEnded, true);
});

test("deleting without a session deletes nothing and is not an error; the flag must be on", async () => {
  const account = await store.accountForEmail("a@b.co");
  await store.putBackup(account.id, 0, "h", "{}", Date.now());
  assert.deepEqual(await deleteAccountAction(), { ok: true });
  assert.ok((await store.getBackup(account.id)) !== null);
  signedInAs = account.id;
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.deepEqual(await deleteAccountAction(), { ok: false });
  assert.ok((await store.getBackup(account.id)) !== null);
});

describe("send limits", () => {
  const address = (n: number) => `parent${n}@b.co`;

  // The wire answer of a refused request: the same object whatever the address.
  const refused = { ok: false, error: "rate-limited" };

  test("one network can ask for only so many codes, whatever the addresses; another network is not affected", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax; n += 1) {
      assert.deepEqual(await requestSignInCode(address(n), CONSENT_VERSION), { ok: true });
    }
    assert.equal(sent.length, SIGN_IN_LIMITS.ipMax);
    assert.deepEqual(await requestSignInCode(address(99), CONSENT_VERSION), refused);
    assert.equal(sent.length, SIGN_IN_LIMITS.ipMax);
    ipBucket = "198.51.100.2";
    assert.deepEqual(await requestSignInCode(address(99), CONSENT_VERSION), { ok: true });
  });

  test("the refusal is the same for a new address, one that asked a moment ago and one with an account", async () => {
    await requestSignInCode("known@b.co", CONSENT_VERSION);
    await store.accountForEmail("account@b.co");
    for (let n = 1; n < SIGN_IN_LIMITS.ipMax; n += 1) await requestSignInCode(address(n), CONSENT_VERSION);
    const answers = await Promise.all([
      requestSignInCode("brand-new@b.co", CONSENT_VERSION),
      requestSignInCode("known@b.co", CONSENT_VERSION),
      requestSignInCode("account@b.co", CONSENT_VERSION),
    ]);
    for (const answer of answers) assert.deepEqual(answer, refused);
  });

  test("a repeat inside the cooldown still counts against the network, so the limit cannot be read off an address", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax; n += 1) await requestSignInCode("same@b.co", CONSENT_VERSION);
    assert.equal(sent.length, 1);
    assert.deepEqual(await requestSignInCode("other@b.co", CONSENT_VERSION), refused);
    assert.deepEqual(await requestSignInCode("same@b.co", CONSENT_VERSION), refused);
  });

  test("the cap for the whole app stops every network, and says so in the log", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let n = 0; n < SIGN_IN_LIMITS.hourMax; n += 1) {
      ipBucket = `192.0.2.${n}`;
      assert.deepEqual(await requestSignInCode(address(n), CONSENT_VERSION), { ok: true });
    }
    ipBucket = "192.0.2.250";
    assert.deepEqual(await requestSignInCode(address(99), CONSENT_VERSION), refused);
    assert.equal(sent.length, SIGN_IN_LIMITS.hourMax);
    assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("cap")));
    warn.mockRestore();
  });

  test("a request that is not valid, or cannot be served, uses none of the budget", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      assert.deepEqual(await requestSignInCode("nope", CONSENT_VERSION), { ok: false, error: "invalid-email" });
    }
    origin = null;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      assert.deepEqual(await requestSignInCode(address(n), CONSENT_VERSION), { ok: false, error: "unavailable" });
    }
    warn.mockRestore();
    origin = "http://naptap.test";
    assert.deepEqual(await requestSignInCode(address(0), CONSENT_VERSION), { ok: true });
  });

  test("a code that was never sent gives its slot back, so a broken mailer does not lock the parent out", async () => {
    canSend = false;
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      assert.deepEqual(await requestSignInCode(address(n), CONSENT_VERSION), { ok: false, error: "unavailable" });
    }
    throwOnSend = true;
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      await assert.rejects(requestSignInCode(address(n), CONSENT_VERSION), /mailer down/);
    }
    throwOnSend = false;
    canSend = true;
    assert.deepEqual(await requestSignInCode(address(0), CONSENT_VERSION), { ok: true });
    assert.equal(sent.length, 1);
  });

  test("a failed send frees only its own slot", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax - 1; n += 1) await requestSignInCode(address(n), CONSENT_VERSION);
    canSend = false;
    assert.deepEqual(await requestSignInCode(address(50), CONSENT_VERSION), { ok: false, error: "unavailable" });
    canSend = true;
    assert.deepEqual(await requestSignInCode(address(51), CONSENT_VERSION), { ok: true });
    assert.deepEqual(await requestSignInCode(address(52), CONSENT_VERSION), refused);
  });

  test("the store keeps a hash of the network, not the address", async () => {
    await requestSignInCode("a@b.co", CONSENT_VERSION);
    const stored = JSON.stringify(persistence.load());
    assert.ok(!stored.includes("203.0.113.7"));
  });
});

test("every request for a code is counted by how it ended, a throw as an error", async () => {
  const counts = async () =>
    Object.fromEntries(
      (await store.outcomeCounts("2000-01-01", "2999-12-31"))
        .filter((row) => row.name === "signin.request")
        .map((row) => [row.outcome, row.count]),
    );
  await requestSignInCode("a@b.co", CONSENT_VERSION);
  await requestSignInCode("a@b.co", CONSENT_VERSION);
  await requestSignInCode("not an address", CONSENT_VERSION);
  await requestSignInCode("c@d.co", "old");
  canSend = false;
  await requestSignInCode("e@f.co", CONSENT_VERSION);
  throwOnSend = true;
  await assert.rejects(requestSignInCode("g@h.co", CONSENT_VERSION), /mailer down/);
  origin = null;
  await requestSignInCode("i@j.co", CONSENT_VERSION);
  assert.deepEqual(await counts(), {
    sent: 1,
    cooldown: 1,
    "invalid-email": 1,
    "consent-required": 1,
    "send-failed": 1,
    error: 1,
    "no-public-url": 1,
  });
});

test("the app-wide cap and a network's own limit are counted apart", async () => {
  for (let i = 0; i < SIGN_IN_LIMITS.ipMax + 1; i += 1) await requestSignInCode(`n${i}@x.pt`, CONSENT_VERSION);
  const outcomes = (await store.outcomeCounts("2000-01-01", "2999-12-31")).map((row) => row.outcome);
  assert.ok(outcomes.includes("ip-limit"));
  assert.ok(!outcomes.includes("cap-reached"));
});
