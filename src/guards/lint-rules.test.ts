import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { beforeAll, test } from "vitest";

// The project's own lint rules (eslint.config.mjs), pinned by example so that dropping one fails
// `npm run check`. Each came out of a review finding.
let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({ cwd: process.cwd() });
});

async function messages(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((m) => `${m.ruleId}: ${m.message}`);
}

const SERVER_FILE = "src/backup/server/example.ts";

test("Date.UTC is refused: it reads years 0 to 99 as 1900 to 1999 (#67)", async () => {
  assert.equal((await messages("src/lib/example.ts", "export const ms = Date.UTC(2026, 0, 1);")).length, 1);
});

test("Date.UTC stays allowed in the inbox parser, which checks the year first", async () => {
  assert.deepEqual(await messages("src/inbox/parse.ts", "export const ms = Date.UTC(2026, 0, 1);"), []);
});

test("console.log is refused in server code: a log line is where a link or an address leaks (#74)", async () => {
  assert.equal((await messages(SERVER_FILE, 'console.log("hello");')).length, 1);
  assert.deepEqual(await messages(SERVER_FILE, 'console.warn("hello");'), []);
});

test("server tests may use console", async () => {
  assert.deepEqual(await messages("src/backup/server/example.test.ts", 'console.log("hello");'), []);
});

test("fetch in server code needs a signal, so a stalled host cannot hold the request (#74)", async () => {
  const bare = 'export const go = () => fetch("https://example.com", { method: "POST" });';
  const bounded = 'export const go = () => fetch("https://example.com", { signal: AbortSignal.timeout(8_000) });';
  assert.equal((await messages(SERVER_FILE, bare)).length, 1);
  assert.equal((await messages(SERVER_FILE, 'export const go = () => fetch("https://example.com");')).length, 1);
  assert.deepEqual(await messages(SERVER_FILE, bounded), []);
});

test("fetch in client code is not restricted", async () => {
  assert.deepEqual(await messages("src/backup/client.ts", 'export const go = () => fetch("/api/session");'), []);
});

test("an unused variable is an error, not a warning (#67: a test built withKey and never sent it)", async () => {
  const [result] = await eslint.lintText("export function f() { const unused = 1; return 2; }", {
    filePath: "src/lib/example.ts",
  });
  assert.deepEqual(
    result.messages.map((m) => [m.ruleId, m.severity]),
    [["@typescript-eslint/no-unused-vars", 2]],
  );
});

test("the null comparison rule for tests still applies", async () => {
  const code = 'import assert from "node:assert/strict";\nassert.equal(1, null);';
  assert.equal((await messages("src/lib/example.test.ts", code)).length, 1);
});

test("rounding an amount to two decimals is refused in the daybook: refuse it instead (#81)", async () => {
  const code = "export const round = (v: number) => Math.round(v * 100) / 100;";
  assert.equal((await messages("src/daybook/example.ts", code)).length, 1);
  assert.deepEqual(await messages("src/lib/example.ts", code), []);
});

test("a commit recipe must build from the state it is handed, not ignore it (#118)", async () => {
  const file = "src/backup/example.ts";
  const ignores = "export const go = (commit: (r: (s: number) => number) => boolean, next: number) => commit(() => next);";
  const builds = "export const go = (commit: (r: (s: number) => number) => boolean) => commit((current) => current + 1);";
  const viaDeps = "export const go = (deps: { commit: (r: (s: number) => number) => boolean }, next: number) => deps.commit(() => next);";
  assert.equal((await messages(file, ignores)).length, 1);
  assert.equal((await messages("src/inbox/example.ts", viaDeps)).length, 1);
  assert.deepEqual(await messages(file, builds), []);
});

test("server code under src/backup keeps its fetch rule next to the commit rule", async () => {
  const bare = 'export const go = () => fetch("https://example.com", { method: "POST" });';
  assert.equal((await messages(SERVER_FILE, bare)).length, 1);
});
