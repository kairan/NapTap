import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { beforeAll, test } from "vitest";
import { timeLimit } from "@/time-limit.mts";

// The project's own lint rules (eslint.config.mjs), pinned by example so that dropping one fails
// `pnpm run check`. Each came out of a review finding.
let eslint: ESLint;

// The first src/naptap file starts TypeScript's project service for the type-aware lint, which
// takes seconds on CI. Paying it here keeps it out of whichever test happens to lint one first.
beforeAll(async () => {
  eslint = new ESLint({ cwd: process.cwd() });
  await eslint.lintText("export {};", { filePath: "src/naptap/example.ts" });
}, timeLimit(60_000));

async function messages(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((m) => `${m.ruleId}: ${m.message}`);
}

const SERVER_FILE = "src/server/example.ts";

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
  assert.deepEqual(await messages("src/server/example.test.ts", 'console.log("hello");'), []);
});

test("fetch in server code needs a signal, so a stalled host cannot hold the request (#74)", async () => {
  const bare = 'export const go = () => fetch("https://example.com", { method: "POST" });';
  const bounded = 'export const go = () => fetch("https://example.com", { signal: AbortSignal.timeout(8_000) });';
  assert.equal((await messages(SERVER_FILE, bare)).length, 1);
  assert.equal((await messages(SERVER_FILE, 'export const go = () => fetch("https://example.com");')).length, 1);
  assert.deepEqual(await messages(SERVER_FILE, bounded), []);
});

test("Effect.tryPromise and UnknownError are refused in server code: a throw stays a defect (ADR 0004)", async () => {
  const file = "src/backup/server/backup-api.ts";
  const bare = 'import { Effect } from "effect";\nexport const go = () => Effect.tryPromise(() => fetch("/x", { signal: AbortSignal.timeout(1) }));';
  const handled = 'import { Cause } from "effect";\nexport const is = (e: unknown) => Cause.isUnknownError(e) || e instanceof Cause.UnknownError;';
  assert.equal((await messages(file, bare)).length, 1);
  assert.equal((await messages(file, handled)).length, 1);
  assert.deepEqual(await messages(file, 'import { Effect } from "effect";\nexport const go = () => Effect.promise(async () => 1);'), []);
  // The block that holds these selectors also holds the fetch one: a second block would drop it.
  assert.equal((await messages(file, 'export const go = () => fetch("https://example.com");')).length, 1);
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

test("rounding an amount to two decimals is refused in src/naptap: refuse it instead (#81)", async () => {
  const code = "export const round = (v: number) => Math.round(v * 100) / 100;";
  assert.equal((await messages("src/naptap/example.ts", code)).length, 1);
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

// {placeholders} are filled in one pass. no-restricted-syntax holds one list per file, so every
// block that sets one repeats the placeholder selector: each file kind is tried below.
const CHAINED = 'export const go = (t: string, a: string) => t.replace("{n}", a);';
const FILLED = 'import { fill } from "./i18n.ts";\nexport const go = (t: string, a: string) => fill(t, { n: a });';

test("a {placeholder} replace is refused everywhere in src, so fill() does the one pass", async () => {
  for (const file of [
    "src/lib/example.ts",
    "src/naptap/example.tsx",
    "src/backup/example.ts",
    "src/inbox/example.tsx",
    SERVER_FILE,
    "src/app/api/example/route.ts",
  ]) {
    const found = await messages(file, CHAINED);
    assert.equal(found.length, 1, file);
    assert.match(found[0], /fill\(template/);
  }
  const template = "export const go = (t: string, a: string) => t.replaceAll(`{n}`, a);";
  assert.equal((await messages("src/lib/example.ts", template)).length, 1);
});

test("fill() and a replace without a {placeholder} pass", async () => {
  assert.deepEqual(await messages("src/naptap/example.ts", FILLED), []);
  assert.deepEqual(await messages("src/lib/example.ts", 'export const go = (t: string) => t.replace(",", ".");'), []);
  assert.deepEqual(await messages("src/lib/example.ts", "export const go = (t: string) => t.replace(/^\\//, \"\");"), []);
});

test("a {placeholder} in a regex or after an interpolation is refused too; a lone brace is not one (#147)", async () => {
  const file = "src/lib/example.ts";
  const regex = "export const go = (t: string, a: string) => t.replace(/\\{reason\\}/, a);";
  const afterInterpolation = "export const go = (t: string, a: string, p: string) => t.replace(`${p}{reason}`, a);";
  const loneBrace = 'export const go = (t: string) => t.replace("{", "");';
  assert.equal((await messages(file, regex)).length, 1);
  assert.equal((await messages(file, afterInterpolation)).length, 1);
  assert.deepEqual(await messages(file, loneBrace), []);
  for (const quantifier of ["/\\d{1,3}/", "/\\s{2,}/", "/\\p{L}+/gu", "/\\u{1F600}/u"]) {
    assert.deepEqual(await messages(file, `export const go = (t: string) => t.replace(${quantifier}, "");`), [], quantifier);
  }
});

test("tests may chain replace on a {placeholder}", async () => {
  assert.deepEqual(await messages("src/lib/example.test.ts", CHAINED), []);
});

test("blocks that set no-restricted-syntax keep their own selectors next to the placeholder one", async () => {
  const round = "export const round = (v: number) => Math.round(v * 100) / 100;";
  const ignoresRecipe = "export const go = (commit: (r: () => number) => boolean) => commit(() => 1);";
  const bareFetch = 'export const go = () => fetch("https://example.com");';
  assert.equal((await messages("src/naptap/example.ts", `${round}\n${CHAINED.replace("export const go", "export const other")}`)).length, 2);
  assert.equal((await messages("src/backup/example.ts", `${ignoresRecipe}\n${CHAINED.replace("export const go", "export const other")}`)).length, 2);
  assert.equal((await messages(SERVER_FILE, `${bareFetch}\n${CHAINED.replace("export const go", "export const other")}`)).length, 2);
});

test("a busy flag raised in an async function is lowered in a finally (#67)", async () => {
  const file = "src/backup/example.tsx";
  const leaks =
    "export async function submit(setBusy: (b: boolean) => void, send: () => Promise<void>) {\n  setBusy(true);\n  await send();\n  setBusy(false);\n}";
  const leaksInCatch =
    "export async function submit(setBusy: (b: boolean) => void, send: () => Promise<void>) {\n  setBusy(true);\n  try {\n    await send();\n  } catch {\n    setBusy(false);\n  }\n}";
  const wrongFlag =
    "export async function go(setKeyBusy: (b: boolean) => void, setBusy: (b: boolean) => void, send: () => Promise<void>) {\n  setKeyBusy(true);\n  try {\n    await send();\n  } finally {\n    setBusy(false);\n  }\n}";
  const tryFinally =
    "export async function submit(setBusy: (b: boolean) => void, send: () => Promise<void>) {\n  setBusy(true);\n  try {\n    await send();\n  } finally {\n    setBusy(false);\n  }\n}";
  const promiseFinally =
    "export async function submit(setPending: (b: boolean) => void, send: () => Promise<number>) {\n  setPending(true);\n  const result = await send().finally(() => setPending(false));\n  return result;\n}";
  for (const code of [leaks, leaksInCatch, wrongFlag]) {
    const found = await messages(file, code);
    assert.equal(found.length, 1, code);
    assert.match(found[0], /^naptap\/settle-busy: /);
  }
  assert.deepEqual(await messages(file, tryFinally), []);
  assert.deepEqual(await messages(file, promiseFinally), []);
});

test("every await before the flag is lowered needs the finally, not just one of them (#147)", async () => {
  const file = "src/backup/example.tsx";
  const head = "export async function submit(setBusy: (b: boolean) => void, send: () => Promise<void>, cached: boolean) {\n";
  const otherBranch = `${head}  if (cached) {\n    setBusy(true);\n    await send();\n    setBusy(false);\n    return;\n  }\n  setBusy(true);\n  try {\n    await send();\n  } finally {\n    setBusy(false);\n  }\n}`;
  const laterRaise = `${head}  setBusy(true);\n  await send().finally(() => setBusy(false));\n  setBusy(true);\n  await send();\n}`;
  const storedNotCalled = `${head}  setBusy(true);\n  try {\n    await send();\n  } finally {\n    const clear = () => setBusy(false);\n    void clear;\n  }\n}`;
  const signingOut =
    "export async function signOut(setSigningOut: (b: boolean) => void, send: () => Promise<void>) {\n  setSigningOut(true);\n  await send();\n  setSigningOut(false);\n}";
  for (const code of [otherBranch, laterRaise, storedNotCalled, signingOut]) {
    const found = await messages(file, code);
    assert.equal(found.filter((m) => m.startsWith("naptap/settle-busy")).length, 1, code);
  }
});

test("a helper that lowers the flag settles it, in a finally or as the .finally callback (#147)", async () => {
  const file = "src/backup/example.tsx";
  const head = "export async function submit(setBusy: (b: boolean) => void, send: () => Promise<void>) {\n  const clear = () => setBusy(false);\n";
  const inFinally = `${head}  setBusy(true);\n  try {\n    await send();\n  } finally {\n    clear();\n  }\n}`;
  const asCallback = `${head}  setBusy(true);\n  await send().finally(clear);\n}`;
  assert.deepEqual(await messages(file, inFinally), []);
  assert.deepEqual(await messages(file, asCallback), []);
});

test("settle-busy reads helpers by scope, for await, and a .finally that awaits first (#147)", async () => {
  const file = "src/backup/example.tsx";
  const sig = "(setBusy: (b: boolean) => void, send: () => Promise<void>, report: () => Promise<void>, items: AsyncIterable<number>)";
  const sameNameElsewhere = `export async function first${sig} {\n  const clear = () => {};\n  setBusy(true);\n  try {\n    await send();\n  } finally {\n    clear();\n  }\n}\nexport async function second${sig} {\n  const clear = () => setBusy(false);\n  setBusy(true);\n  try {\n    await send();\n  } finally {\n    clear();\n  }\n}`;
  const nestedInHelper = `export async function go${sig} {\n  const clear = () => {\n    const inner = () => setBusy(false);\n    void inner;\n  };\n  setBusy(true);\n  try {\n    await send();\n  } finally {\n    clear();\n  }\n}`;
  const forAwait = `export async function go${sig} {\n  setBusy(true);\n  for await (const item of items) void item;\n  setBusy(false);\n}`;
  const awaitsInFinally = `export async function go${sig} {\n  setBusy(true);\n  await send().finally(async () => {\n    await report();\n    setBusy(false);\n  });\n}`;
  for (const code of [sameNameElsewhere, nestedInHelper, forAwait, awaitsInFinally]) {
    const found = await messages(file, code);
    assert.equal(found.filter((m) => m.startsWith("naptap/settle-busy")).length, 1, code);
  }
});

test("settle-busy passes a flag already lowered, an await in the catch, and a .finally behind .catch (#147)", async () => {
  const file = "src/backup/example.tsx";
  const sig = "(setBusy: (b: boolean) => void, send: () => Promise<void>, report: (e?: unknown) => Promise<void>)";
  const loweredByFinally = `export async function go${sig} {\n  setBusy(true);\n  await send().finally(() => setBusy(false));\n  await report();\n}`;
  const loweredByHelper = `export async function go${sig} {\n  const clear = () => setBusy(false);\n  setBusy(true);\n  try {\n    await send();\n  } finally {\n    clear();\n  }\n  await report();\n}`;
  const awaitInCatch = `export async function go${sig} {\n  setBusy(true);\n  try {\n    await send();\n  } catch (error) {\n    await report(error);\n  } finally {\n    setBusy(false);\n  }\n}`;
  const finallyThenCatch = `export async function go${sig} {\n  setBusy(true);\n  await send().finally(() => setBusy(false)).catch(report);\n}`;
  for (const code of [loweredByFinally, loweredByHelper, awaitInCatch, finallyThenCatch]) {
    assert.deepEqual(await messages(file, code), [], code);
  }
});

test("a busy flag in a function that never awaits is not read, and neither is another name", async () => {
  const file = "src/backup/example.tsx";
  assert.deepEqual(await messages(file, "export function go(setBusy: (b: boolean) => void) {\n  setBusy(true);\n}"), []);
  assert.deepEqual(
    await messages(file, "export async function go(setOpen: (b: boolean) => void) {\n  setOpen(true);\n  await Promise.resolve();\n}"),
    [],
  );
});

test("React hook warnings are errors: a missing dependency fails the lint, it does not scroll by", async () => {
  const code =
    'import { useEffect } from "react";\nexport function useThing(value: number, run: (v: number) => void) {\n  useEffect(() => {\n    run(value);\n  }, []);\n}';
  const [result] = await eslint.lintText(code, { filePath: "src/lib/example.ts" });
  assert.deepEqual(
    result.messages.map((m) => [m.ruleId, m.severity]),
    [["react-hooks/exhaustive-deps", 2]],
  );
});

test("lint skips what the merge gate leaves in the checkout, so the next check there stays green", async () => {
  for (const path of [
    "playwright-report/trace/sw.bundle.js",
    "test-results/smoke/trace.js",
    ".lighthouseci/report.js",
  ]) {
    assert.ok(await eslint.isPathIgnored(path), path);
  }
  assert.equal(await eslint.isPathIgnored("src/naptap/app.tsx"), false);
});

const COMMIT_SIG = "commit: (r: (s: number, at: Date) => number) => boolean";

test("a commit is stamped with the instant it hands the recipe, not the shown second (architecture review R1)", async () => {
  const file = "src/naptap/logger/example.tsx";
  for (const code of [
    `export const go = (${COMMIT_SIG}, now: number) => commit((s) => s + now);`,
    `export const go = (${COMMIT_SIG}, nowDate: Date) => commit((s) => s + nowDate.getTime());`,
    `export const go = (${COMMIT_SIG}, readNow: () => number) => commit((s) => s + readNow());`,
    `export const go = (${COMMIT_SIG}) => commit((s) => s + Date.now());`,
    `export const go = (${COMMIT_SIG}) => commit((s) => s + new Date().getTime());`,
  ]) {
    const found = await messages(file, code);
    assert.equal(found.length, 1, code);
    assert.match(found[0], /commit\(\(state, at\) =>/);
  }
  assert.deepEqual(await messages(file, `export const go = (${COMMIT_SIG}) => commit((s, at) => s + at.getTime());`), []);
  // A time read from the stored log is not the clock.
  assert.deepEqual(
    await messages(file, `export const go = (${COMMIT_SIG}, startedAt: string) => commit((s) => s + new Date(startedAt).getTime());`),
    [],
  );
});

test("a recipe that ignores its state is refused in the app too, not only in backup and inbox (R3)", async () => {
  const code = `export const go = (${COMMIT_SIG}, next: number) => commit(() => next);`;
  assert.equal((await messages("src/naptap/account/example.tsx", code)).length, 1);
});

test("equality through JSON.stringify is refused everywhere in src (R4, Compare what is stored)", async () => {
  const both = "export const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);";
  const one = "export const differs = (a: object, b: string) => JSON.stringify(a) !== b;";
  for (const file of ["src/naptap/domain/example.ts", "src/backup/example.ts", SERVER_FILE, "src/lib/example.ts"]) {
    assert.equal((await messages(file, both)).length, 1, file);
    assert.equal((await messages(file, one)).length, 1, file);
  }
  assert.deepEqual(await messages("src/lib/example.ts", "export const text = (a: object) => JSON.stringify(a);"), []);
});

test("the domain reads no clock and imports no React (R9, Pure core)", async () => {
  const file = "src/naptap/domain/example.ts";
  for (const code of [
    "export const at = () => Date.now();",
    "export const at = () => new Date();",
    "export const at = (now = new Date()) => now;",
    'import { useState } from "react";\nexport const hook = useState;',
  ]) {
    assert.equal((await messages(file, code)).length, 1, code);
  }
  assert.deepEqual(await messages(file, "export const at = (now: Date, iso: string) => new Date(iso).getTime() - now.getTime();"), []);
  // A screen may read the clock: it is where the time comes from.
  assert.deepEqual(await messages("src/naptap/today/example.ts", "export const at = () => Date.now();"), []);
  // The domain block repeats the app's selectors, which a later block would otherwise replace.
  const round = "export const round = (v: number) => Math.round(v * 100) / 100;";
  assert.equal((await messages(file, round)).length, 1);
});

test("a switch over a union names every member, with no default to hide a new one (R8)", async () => {
  const file = "src/naptap/domain/example.ts";
  const head = 'type Action = { type: "start" } | { type: "stop" };\nexport function f(action: Action): number {\n  switch (action.type) {\n    case "start":\n      return 1;\n';
  const missing = `${head}  }\n  return 0;\n}`;
  const hiddenByDefault = `${head}    default:\n      return 0;\n  }\n}`;
  const exhaustive = `${head}    case "stop":\n      return 2;\n  }\n}`;
  const needlessDefault = `${head}    case "stop":\n      return 2;\n    default:\n      return 0;\n  }\n}`;
  for (const code of [missing, hiddenByDefault, needlessDefault]) {
    const found = await messages(file, code);
    assert.equal(found.filter((m) => m.startsWith("@typescript-eslint/switch-exhaustiveness-check")).length, 1, code);
  }
  assert.deepEqual(await messages(file, exhaustive), []);
  // A switch over a number or a string needs no case per value.
  assert.deepEqual(
    await messages(file, "export function g(n: number): number {\n  switch (n) {\n    case 1:\n      return 1;\n  }\n  return 0;\n}"),
    [],
  );
});

test("server code reads production through src/server/environment.ts only (R14, Fail closed)", async () => {
  const code = 'export const live = () => process.env.NODE_ENV === "production";';
  for (const file of [SERVER_FILE, "src/backup/server/example.ts", "src/app/api/example/route.ts", "src/alerts/example.ts"]) {
    assert.equal((await messages(file, code)).length, 1, file);
  }
  assert.deepEqual(await messages("src/server/environment.ts", code), []);
  // The server block keeps its other selectors next to this one.
  assert.equal((await messages(SERVER_FILE, 'export const go = () => fetch("https://example.com");')).length, 1);
});

test("text a parent reads goes through t(): bare words between tags are refused outside /design", async () => {
  const bare = "export const A = () => <p>Guardar</p>;";
  const translated = 'import { t } from "@/naptap/i18n";\nexport const A = () => <p>{t("pt", "action.fullForm")} ·</p>;';
  for (const file of ["src/naptap/today/example.tsx", "src/backup/example.tsx", "src/reminders/example.tsx"]) {
    assert.equal((await messages(file, bare)).filter((m) => m.startsWith("react/jsx-no-literals")).length, 1, file);
  }
  // Wrapping the word in braces is not a way round it: the rule's own hint would otherwise lead there.
  const braced = 'export const A = () => <p>{"Guardar"}</p>;';
  assert.equal((await messages("src/naptap/today/example.tsx", braced)).filter((m) => m.startsWith("react/jsx-no-literals")).length, 1);
  assert.deepEqual((await messages("src/naptap/today/example.tsx", translated)).filter((m) => m.startsWith("react/jsx-no-literals")), []);
  assert.deepEqual((await messages("src/naptap/design/example.tsx", bare)).filter((m) => m.startsWith("react/jsx-no-literals")), []);
});
