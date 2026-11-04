// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { createStore, memoryPersistence, type BackupStore } from "@/backup/server/store";
import { runDailyReport } from "./report.ts";

let store: BackupStore;
vi.mock("@/backup/server", () => ({ getStore: () => store }));

const TUESDAY = Date.parse("2026-11-03T04:17:00Z");
const MONDAY = Date.parse("2026-11-09T04:17:00Z");
type Sent = { url: string; headers: Record<string, string>; body: { from: string; to: string[]; subject: string; text: string } };
let sent: Sent[];
let answer: () => Promise<Response>;

beforeEach(() => {
  store = createStore(memoryPersistence());
  sent = [];
  answer = async () => new Response("{}", { status: 200 });
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NAPTAP_ALERT_EMAIL", "ops@naptap.test");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NAPTAP_EMAIL_FROM", "NapTap <entrar@naptap.test>");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return answer();
  });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("yesterday's failures are emailed to the operator, once per day by the idempotency key", async () => {
  await store.countOutcome("2026-11-02", "signin.request", "send-failed");
  assert.equal(await runDailyReport(TUESDAY), "sent");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://api.resend.com/emails");
  assert.equal(sent[0].headers["Idempotency-Key"], "naptap-report-2026-11-03");
  assert.deepEqual(sent[0].body.to, ["ops@naptap.test"]);
  assert.equal(sent[0].body.from, "NapTap <entrar@naptap.test>");
  assert.equal(sent[0].body.subject, "NapTap: 1 failure on 2026-11-02");
});

test("a quiet weekday sends nothing", async () => {
  await store.countOutcome("2026-11-02", "backup.put", "409");
  assert.equal(await runDailyReport(TUESDAY), "quiet");
  assert.equal(sent.length, 0);
});

test("a Monday sends the summary even when nothing was counted", async () => {
  assert.equal(await runDailyReport(MONDAY), "sent");
  assert.match(sent[0].body.subject, /weekly summary/);
});

test("counts past the kept window are dropped, the ones inside it stay", async () => {
  await store.countOutcome("2026-09-28", "backup.put", "409");
  await store.countOutcome("2026-09-29", "backup.put", "409");
  await runDailyReport(TUESDAY);
  assert.deepEqual(
    (await store.outcomeCounts("2000-01-01", "2999-12-31")).map((row) => row.day),
    ["2026-09-29"],
  );
});

test("without an address, a key or a sender nothing is sent and it says so", async () => {
  await store.countOutcome("2026-11-02", "backup.put", "500");
  for (const name of ["NAPTAP_ALERT_EMAIL", "RESEND_API_KEY", "NAPTAP_EMAIL_FROM"]) {
    vi.stubEnv(name, "");
    assert.equal(await runDailyReport(TUESDAY), "unconfigured", name);
    vi.stubEnv(name, name === "NAPTAP_ALERT_EMAIL" ? "ops@naptap.test" : "x");
  }
  assert.equal(sent.length, 0);
});

test("a rejected or failed send, or a store that throws, is a failed report and never a throw", async () => {
  await store.countOutcome("2026-11-02", "backup.put", "500");
  answer = async () => new Response("{}", { status: 422 });
  assert.equal(await runDailyReport(TUESDAY), "failed");
  answer = async () => {
    throw new TypeError("fetch failed");
  };
  assert.equal(await runDailyReport(TUESDAY), "failed");
  store.outcomeCounts = async () => {
    throw new Error("database gone");
  };
  assert.equal(await runDailyReport(TUESDAY), "failed");
});
