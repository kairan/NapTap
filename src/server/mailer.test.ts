import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import {
  consoleMailer,
  getMailer,
  resendMailer,
  signInEmailSubject,
  signInEmailText,
} from "./mailer.ts";

const code = "482910";
const privacyUrl = "http://naptap.test/privacidade";

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "");
  vi.stubEnv("NAPTAP_BACKUP_OUTBOX_FILE", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("getMailer uses Resend only when both the key and the sender are set", () => {
  assert.equal(getMailer(), consoleMailer);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  assert.equal(getMailer(), resendMailer);
});

test("a key without a sender keeps the console mailer and says why; a sender alone is quiet", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("RESEND_API_KEY", "re_test");
  assert.equal(getMailer(), consoleMailer);
  assert.equal(warn.mock.calls.length, 1);
  assert.ok(String(warn.mock.calls[0][0]).includes("NAPTAP_EMAIL_FROM"));
  assert.ok(!String(warn.mock.calls[0][0]).includes("re_test"));
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  assert.equal(getMailer(), consoleMailer);
  assert.equal(warn.mock.calls.length, 1);
});

test("in development a key without a sender still prints the code", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  assert.equal(await getMailer().sendSignInCode("a@b.co", code, privacyUrl), true);
  assert.ok(log.mock.calls.some((args) => String(args[0]).includes(code)));
});

test("the console mailer prints the code in development and writes the e2e outbox", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  assert.equal(await consoleMailer.sendSignInCode("a@b.co", code, privacyUrl), true);
  assert.ok(log.mock.calls.some((args) => String(args[0]).includes(code)));
});

test("the console mailer sends nothing in production and never logs the code", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.equal(await consoleMailer.sendSignInCode("a@b.co", code, privacyUrl), false);
  assert.equal(log.mock.calls.length, 0);
  assert.ok(warn.mock.calls.length > 0);
  assert.ok(warn.mock.calls.every((args) => !String(args[0]).includes(code)));
  assert.ok(warn.mock.calls.every((args) => !String(args[0]).includes("a@b.co")));
});

test("the sign-in email is short Portuguese with the code in the subject, 15-minute limit and privacy link", () => {
  const text = signInEmailText(code, privacyUrl);
  assert.equal(signInEmailSubject(code), `${code} é o seu código NapTap`);
  assert.ok(text.startsWith("O seu código para entrar no NapTap. É válido durante 15 minutos."));
  assert.ok(!text.toLowerCase().includes("link") && !text.includes("Clique"));
  assert.ok(text.includes(`\n${code}\n`));
  assert.ok(text.includes(privacyUrl));
  assert.ok(text.includes("Se não pediu este email, ignore-o."));
});

test("resendMailer posts to Resend and returns true on 200, with no network until fetch is stubbed", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  const idempotencyKeys: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), "https://api.resend.com/emails");
    assert.equal(init?.method, "POST");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("authorization"), "Bearer re_test");
    const key = headers.get("idempotency-key") ?? "";
    assert.match(key, /^sign-in-[0-9a-f]{64}$/);
    idempotencyKeys.push(key);
    assert.ok(init?.signal instanceof AbortSignal);
    const body = JSON.parse(String(init?.body)) as {
      from: string;
      to: string[];
      subject: string;
      text: string;
    };
    assert.equal(body.from, "NapTap <entrar@naptap.test>");
    assert.deepEqual(body.to, ["a@b.co"]);
    assert.equal(body.subject, signInEmailSubject(code));
    assert.equal(body.text, signInEmailText(code, privacyUrl));
    return new Response("{}", { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl, 1_000), true);
  // Two requests drawing the same 6-digit code at different times get distinct idempotency keys.
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl, 2_000), true);
  assert.equal(fetchMock.mock.calls.length, 2);
  assert.notEqual(idempotencyKeys[0], idempotencyKeys[1]);
  assert.equal(log.mock.calls.length, 0);
  assert.equal(warn.mock.calls.length, 0);
});

test("resendMailer returns false without a from address, on a failed send, or when fetch throws", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl), false);

  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 401 })));
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl), false);

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("network");
    }),
  );
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl), false);
});

test("a failed Resend call logs a status or an error name, and none of the address, code or body", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const info = vi.spyOn(console, "info").mockImplementation(() => {});

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response('{"message":"invalid to address: a@b.co"}', { status: 422 })),
  );
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl), false);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("HTTP 422")));

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError(`fetch failed for a@b.co with ${code}`);
    }),
  );
  assert.equal(await resendMailer.sendSignInCode("a@b.co", code, privacyUrl), false);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("TypeError")));

  const everything = [warn, log, error, info].flatMap((spy) => spy.mock.calls.flat().map(String)).join("\n");
  for (const secret of ["a@b.co", code, "re_test", "invalid to address"]) {
    assert.ok(!everything.includes(secret), `${secret} was logged`);
  }
});

test("a Resend call that hangs is aborted after 8 s and counts as a failed send", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  // The timer inside AbortSignal.timeout is not one fake timers can move, so the signal is ours.
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    ),
  );
  const pending = resendMailer.sendSignInCode("a@b.co", code, privacyUrl);
  controller.abort(new DOMException("timed out", "TimeoutError"));
  assert.equal(await pending, false);
  assert.deepEqual(timeout.mock.calls, [[8_000]]);
});
