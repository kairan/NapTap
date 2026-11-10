// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import { deleteAccountAction, requestSignInLink } from "./actions.ts";
import { CONSENT_VERSION } from "./consent.ts";
import { SIGN_IN_LIMITS, hashToken } from "../server/tokens.ts";
import { createStore, memoryPersistence, type ServerStore, type Persistence } from "../server/store.ts";

let persistence: Persistence;
let store: ServerStore;
let ipBucket = "203.0.113.7";
let canSend = true;
let throwOnSend = false;
let origin: string | null = "http://naptap.test";
let lastLink = "";
const sent: { email: string; link: string }[] = [];

vi.mock("../server/index.ts", () => ({ getStore: () => store }));
vi.mock("../server/mailer.ts", () => ({
  getMailer: () => ({
    sendSignInLink: async (email: string, link: string) => {
      lastLink = link;
      if (throwOnSend) throw new Error("mailer down");
      if (!canSend) return false;
      sent.push({ email, link });
      return true;
    },
  }),
}));
let signedInAs: string | null = null;
let sessionEnded = false;

vi.mock("../server/session.ts", () => ({
  currentAccount: async () => (signedInAs ? { id: signedInAs, email: "a@b.co", createdAt: "" } : null),
  endSession: async () => {
    sessionEnded = true;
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
  lastLink = "";
  signedInAs = null;
  sessionEnded = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("a valid email gets a link whose token opens the account", async () => {
  assert.deepEqual(await requestSignInLink("  A@B.co ", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].email, "a@b.co");
  const token = new URL(sent[0].link).searchParams.get("token") ?? "";
  assert.equal(new URL(sent[0].link).pathname, "/sign-in");
  const account = await store.consumeLoginToken(hashToken(token), Date.now());
  assert.equal(account?.email, "a@b.co");
});

describe("consent to the privacy note", () => {
  const refused = { ok: false, error: "consent-required" };

  test("a version the server does not have is refused before anything is stored or counted", async () => {
    for (const version of ["", "2020-01-01", "undefined"]) {
      assert.deepEqual(await requestSignInLink("a@b.co", version), refused);
    }
    assert.equal(sent.length, 0);
    const data = persistence.load();
    assert.deepEqual(data.accounts, {});
    assert.deepEqual(data.tokens, {});
    assert.deepEqual(data.linkRequests, {});
    assert.deepEqual(data.signInAttempts, []);
  });

  test("a refusal for consent does not depend on the address", async () => {
    assert.deepEqual(await requestSignInLink("nope", "old"), refused);
    assert.deepEqual(await requestSignInLink("a@b.co", "old"), refused);
  });

  test("the account records the consent when the link is used, not when it is asked for", async () => {
    await requestSignInLink("a@b.co", CONSENT_VERSION);
    const asked = Object.values(persistence.load().accounts);
    assert.equal(asked.length, 1);
    assert.equal(asked[0].consentVersion, undefined);
    assert.ok(await store.consentVersion(asked[0].id) === null);

    const token = new URL(sent[0].link).searchParams.get("token") ?? "";
    const at = Date.now();
    const account = await store.consumeLoginToken(hashToken(token), at);
    assert.ok(account);
    assert.equal(await store.consentVersion(account.id), CONSENT_VERSION);
    assert.equal(persistence.load().accounts[account.id].consentedAt, new Date(at).toISOString());
  });

  test("a link that was never used leaves its owner with no consent on record", async () => {
    await requestSignInLink("someone-else@b.co", CONSENT_VERSION);
    const [account] = Object.values(persistence.load().accounts);
    assert.ok(await store.consentVersion(account.id) === null);
  });
});

test("an invalid email, or a disabled flag, sends nothing", async () => {
  assert.deepEqual(await requestSignInLink("nope", CONSENT_VERSION), { ok: false, error: "invalid-email" });
  // Text Postgres cannot store is an invalid address, not a 500 on one store.
  assert.deepEqual(await requestSignInLink("a\u0000b@c.co", CONSENT_VERSION), { ok: false, error: "invalid-email" });
  assert.deepEqual(await requestSignInLink("a\ud800@c.co", CONSENT_VERSION), { ok: false, error: "invalid-email" });
  vi.stubEnv("NEXT_PUBLIC_CLOUD_BACKUP", "");
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: false, error: "disabled" });
  assert.equal(sent.length, 0);
});

test("a second request within the window answers the same but sends nothing", async () => {
  await requestSignInLink("a@b.co", CONSENT_VERSION);
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("with no email sender the answer says so instead of claiming a link was sent", async () => {
  canSend = false;
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
});

test("a failed send frees the address, so the retry the screen asks for sends again", async () => {
  canSend = false;
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
  canSend = true;
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
  // The window is back in force once a link has really gone out.
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("the token of a link that was never sent does not work", async () => {
  canSend = false;
  await requestSignInLink("a@b.co", CONSENT_VERSION);
  assert.ok(lastLink !== "");
  const token = new URL(lastLink).searchParams.get("token") ?? "";
  assert.ok((await store.consumeLoginToken(hashToken(token), Date.now())) === null);
});

test("a database failure after the claim frees the address too", async () => {
  const failing = vi.spyOn(store, "saveLoginToken").mockRejectedValueOnce(new Error("database down"));
  await assert.rejects(requestSignInLink("a@b.co", CONSENT_VERSION), /database down/);
  failing.mockRestore();
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: true });
  assert.equal(sent.length, 1);
});

test("a failure while freeing the address does not hide the error that caused it", async () => {
  vi.spyOn(store, "accountForEmail").mockRejectedValueOnce(new Error("database down"));
  vi.spyOn(store, "releaseLinkRequest").mockRejectedValueOnce(new Error("also down"));
  await assert.rejects(requestSignInLink("a@b.co", CONSENT_VERSION), /database down/);
});

test("in production without NAPTAP_PUBLIC_URL nothing is sent, claimed or stored", async () => {
  origin = null;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: false, error: "unavailable" });
  assert.equal(sent.length, 0);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("NAPTAP_PUBLIC_URL")));
  assert.equal(await store.claimLinkRequest("a@b.co", Date.now(), 30_000), true);
  warn.mockRestore();
});

test("a mailer that throws also frees the address, and the error still reaches the caller", async () => {
  canSend = false;
  throwOnSend = true;
  await assert.rejects(requestSignInLink("a@b.co", CONSENT_VERSION), /mailer down/);
  throwOnSend = false;
  canSend = true;
  assert.deepEqual(await requestSignInLink("a@b.co", CONSENT_VERSION), { ok: true });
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

  test("one network can ask for only so many links, whatever the addresses; another network is not affected", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax; n += 1) {
      assert.deepEqual(await requestSignInLink(address(n), CONSENT_VERSION), { ok: true });
    }
    assert.equal(sent.length, SIGN_IN_LIMITS.ipMax);
    assert.deepEqual(await requestSignInLink(address(99), CONSENT_VERSION), refused);
    assert.equal(sent.length, SIGN_IN_LIMITS.ipMax);
    ipBucket = "198.51.100.2";
    assert.deepEqual(await requestSignInLink(address(99), CONSENT_VERSION), { ok: true });
  });

  test("the refusal is the same for a new address, one that asked a moment ago and one with an account", async () => {
    await requestSignInLink("known@b.co", CONSENT_VERSION);
    await store.accountForEmail("account@b.co");
    for (let n = 1; n < SIGN_IN_LIMITS.ipMax; n += 1) await requestSignInLink(address(n), CONSENT_VERSION);
    const answers = await Promise.all([
      requestSignInLink("brand-new@b.co", CONSENT_VERSION),
      requestSignInLink("known@b.co", CONSENT_VERSION),
      requestSignInLink("account@b.co", CONSENT_VERSION),
    ]);
    for (const answer of answers) assert.deepEqual(answer, refused);
  });

  test("a repeat inside the cooldown still counts against the network, so the limit cannot be read off an address", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax; n += 1) await requestSignInLink("same@b.co", CONSENT_VERSION);
    assert.equal(sent.length, 1);
    assert.deepEqual(await requestSignInLink("other@b.co", CONSENT_VERSION), refused);
    assert.deepEqual(await requestSignInLink("same@b.co", CONSENT_VERSION), refused);
  });

  test("the cap for the whole app stops every network, and says so in the log", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let n = 0; n < SIGN_IN_LIMITS.hourMax; n += 1) {
      ipBucket = `192.0.2.${n}`;
      assert.deepEqual(await requestSignInLink(address(n), CONSENT_VERSION), { ok: true });
    }
    ipBucket = "192.0.2.250";
    assert.deepEqual(await requestSignInLink(address(99), CONSENT_VERSION), refused);
    assert.equal(sent.length, SIGN_IN_LIMITS.hourMax);
    assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("cap")));
    warn.mockRestore();
  });

  test("a request that is not valid, or cannot be served, uses none of the budget", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      assert.deepEqual(await requestSignInLink("nope", CONSENT_VERSION), { ok: false, error: "invalid-email" });
    }
    origin = null;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      assert.deepEqual(await requestSignInLink(address(n), CONSENT_VERSION), { ok: false, error: "unavailable" });
    }
    warn.mockRestore();
    origin = "http://naptap.test";
    assert.deepEqual(await requestSignInLink(address(0), CONSENT_VERSION), { ok: true });
  });

  test("a link that was never sent gives its slot back, so a broken mailer does not lock the parent out", async () => {
    canSend = false;
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      assert.deepEqual(await requestSignInLink(address(n), CONSENT_VERSION), { ok: false, error: "unavailable" });
    }
    throwOnSend = true;
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax + 1; n += 1) {
      await assert.rejects(requestSignInLink(address(n), CONSENT_VERSION), /mailer down/);
    }
    throwOnSend = false;
    canSend = true;
    assert.deepEqual(await requestSignInLink(address(0), CONSENT_VERSION), { ok: true });
    assert.equal(sent.length, 1);
  });

  test("a failed send frees only its own slot", async () => {
    for (let n = 0; n < SIGN_IN_LIMITS.ipMax - 1; n += 1) await requestSignInLink(address(n), CONSENT_VERSION);
    canSend = false;
    assert.deepEqual(await requestSignInLink(address(50), CONSENT_VERSION), { ok: false, error: "unavailable" });
    canSend = true;
    assert.deepEqual(await requestSignInLink(address(51), CONSENT_VERSION), { ok: true });
    assert.deepEqual(await requestSignInLink(address(52), CONSENT_VERSION), refused);
  });

  test("the store keeps a hash of the network, not the address", async () => {
    await requestSignInLink("a@b.co", CONSENT_VERSION);
    const stored = JSON.stringify(persistence.load());
    assert.ok(!stored.includes("203.0.113.7"));
  });
});

test("every request for a link is counted by how it ended, a throw as an error", async () => {
  const counts = async () =>
    Object.fromEntries(
      (await store.outcomeCounts("2000-01-01", "2999-12-31"))
        .filter((row) => row.name === "signin.request")
        .map((row) => [row.outcome, row.count]),
    );
  await requestSignInLink("a@b.co", CONSENT_VERSION);
  await requestSignInLink("a@b.co", CONSENT_VERSION);
  await requestSignInLink("not an address", CONSENT_VERSION);
  await requestSignInLink("c@d.co", "old");
  canSend = false;
  await requestSignInLink("e@f.co", CONSENT_VERSION);
  throwOnSend = true;
  await assert.rejects(requestSignInLink("g@h.co", CONSENT_VERSION), /mailer down/);
  origin = null;
  await requestSignInLink("i@j.co", CONSENT_VERSION);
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
  for (let i = 0; i < SIGN_IN_LIMITS.ipMax + 1; i += 1) await requestSignInLink(`n${i}@x.pt`, CONSENT_VERSION);
  const outcomes = (await store.outcomeCounts("2000-01-01", "2999-12-31")).map((row) => row.outcome);
  assert.ok(outcomes.includes("ip-limit"));
  assert.ok(!outcomes.includes("cap-reached"));
});
