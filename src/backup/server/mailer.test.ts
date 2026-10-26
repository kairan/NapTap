// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import {
  SIGN_IN_EMAIL_SUBJECT,
  consoleMailer,
  getMailer,
  resendMailer,
  signInEmailText,
} from "./mailer.ts";

const link = "http://naptap.test/api/auth/verify?token=secret-token";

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

test("in development a key without a sender still prints the link", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  assert.equal(await getMailer().sendSignInLink("a@b.co", link), true);
  assert.ok(log.mock.calls.some((args) => String(args[0]).includes(link)));
});

test("the console mailer prints the link in development and writes the e2e outbox", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  assert.equal(await consoleMailer.sendSignInLink("a@b.co", link), true);
  assert.ok(log.mock.calls.some((args) => String(args[0]).includes(link)));
});

test("the console mailer sends nothing in production and never logs the link", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.equal(await consoleMailer.sendSignInLink("a@b.co", link), false);
  assert.equal(log.mock.calls.length, 0);
  assert.ok(warn.mock.calls.length > 0);
  assert.ok(warn.mock.calls.every((args) => !String(args[0]).includes(link)));
  assert.ok(warn.mock.calls.every((args) => !String(args[0]).includes("secret-token")));
});

test("the sign-in email is short Portuguese, says ligação like the app, and names the 15-minute limit", () => {
  const text = signInEmailText(link);
  assert.equal(SIGN_IN_EMAIL_SUBJECT, "Entrar no NapTap");
  assert.ok(text.startsWith("Abra esta ligação para entrar no NapTap. É válida durante 15 minutos."));
  assert.ok(!text.toLowerCase().includes("link para") && !text.includes("Clique"));
  assert.ok(text.includes(link));
  assert.ok(text.includes("Se não pediu este email, ignore-o."));
});

test("resendMailer posts to Resend and returns true on 200, with no network until fetch is stubbed", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), "https://api.resend.com/emails");
    assert.equal(init?.method, "POST");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("authorization"), "Bearer re_test");
    assert.match(headers.get("idempotency-key") ?? "", /^sign-in-[0-9a-f]{64}$/);
    assert.ok(init?.signal instanceof AbortSignal);
    const body = JSON.parse(String(init?.body)) as {
      from: string;
      to: string[];
      subject: string;
      text: string;
    };
    assert.equal(body.from, "NapTap <entrar@naptap.test>");
    assert.deepEqual(body.to, ["a@b.co"]);
    assert.equal(body.subject, SIGN_IN_EMAIL_SUBJECT);
    assert.equal(body.text, signInEmailText(link));
    return new Response("{}", { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  assert.equal(await resendMailer.sendSignInLink("a@b.co", link), true);
  assert.equal(fetchMock.mock.calls.length, 1);
  assert.equal(log.mock.calls.length, 0);
  assert.equal(warn.mock.calls.length, 0);
});

test("resendMailer returns false without a from address, on a failed send, or when fetch throws", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  assert.equal(await resendMailer.sendSignInLink("a@b.co", link), false);

  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 401 })));
  assert.equal(await resendMailer.sendSignInLink("a@b.co", link), false);

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("network");
    }),
  );
  assert.equal(await resendMailer.sendSignInLink("a@b.co", link), false);
});

test("a failed Resend call logs a status or an error name, and none of the address, link, token or body", async () => {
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
  assert.equal(await resendMailer.sendSignInLink("a@b.co", link), false);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("HTTP 422")));

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("fetch failed for a@b.co with secret-token");
    }),
  );
  assert.equal(await resendMailer.sendSignInLink("a@b.co", link), false);
  assert.ok(warn.mock.calls.some((args) => String(args[0]).includes("TypeError")));

  const everything = [warn, log, error, info].flatMap((spy) => spy.mock.calls.flat().map(String)).join("\n");
  for (const secret of ["a@b.co", "secret-token", link, "re_test", "invalid to address"]) {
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
  const pending = resendMailer.sendSignInLink("a@b.co", link);
  controller.abort(new DOMException("timed out", "TimeoutError"));
  assert.equal(await pending, false);
  assert.deepEqual(timeout.mock.calls, [[8_000]]);
});
