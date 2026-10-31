import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { ACCOUNT_HEADER, backupApi } from "./client.ts";

let calls: { input: string; init?: RequestInit }[];
let answer: Response;

beforeEach(() => {
  calls = [];
  answer = new Response("{}", { status: 401 });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      calls.push({ input, init });
      return answer;
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a PUT names the account the phone is linked to in its body", async () => {
  await backupApi.put({ accountId: "acc-a", baseVersion: 0, hash: "h", body: "{}" });
  assert.equal(JSON.parse(String(calls[0].init?.body)).accountId, "acc-a");
});

test("a GET names the account the phone is linked to in a header", async () => {
  await backupApi.get("acc-a");
  const headers = calls[0].init?.headers as Record<string, string>;
  assert.equal(headers[ACCOUNT_HEADER], "acc-a");
});

test("a 401 (including wrong-account) is unauthorized, never a conflict, on both calls", async () => {
  answer = Response.json({ error: "wrong-account" }, { status: 401 });
  assert.deepEqual(await backupApi.put({ accountId: "a", baseVersion: 0, hash: "h", body: "{}" }), {
    kind: "unauthorized",
  });
  answer = Response.json({ error: "wrong-account" }, { status: 401 });
  assert.deepEqual(await backupApi.get("a"), { kind: "unauthorized" });
});
