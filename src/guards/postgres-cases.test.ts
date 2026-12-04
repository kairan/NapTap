import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";

// Review rule "Real Postgres": pg-mem has no transactions, row locks or concurrency, so every
// store method is called at least once in the suite that runs on a real database. Nine had
// slipped past review before this guard (#170's survey). A method that needs no real-database
// case goes in the map with the reason, and the reviewer sees both.

const INTERFACES = [
  { file: "src/server/store.ts", name: "ServerStore" },
  { file: "src/inbox/server/inbox-store.ts", name: "InboxStore" },
  { file: "src/reminders/server/reminder-store.ts", name: "ReminderStore" },
];
const REAL_SUITE = "src/server/postgres-real.test.ts";
const NO_REAL_CASE_ON_PURPOSE = new Map<string, string>();

/** The method names declared in `interface name` (two-space indented, as Prettier writes them). */
function storeMethods(source: string, name: string): string[] {
  const start = source.search(new RegExp(`^export interface ${name}\\b.*\\{$`, "m"));
  if (start < 0) throw new Error(`interface ${name} not found`);
  const body = source.slice(start, source.indexOf("\n}", start));
  return [...body.matchAll(/^ {2}(\w+)\(/gm)].map((match) => match[1]);
}

function missingCases(methods: string[], suite: string, onPurpose: Map<string, string>): string[] {
  return methods.filter((method) => !onPurpose.has(method) && !new RegExp(`\\.${method}\\(`).test(suite));
}

test("every store method has a case on a real Postgres", () => {
  const methods = INTERFACES.flatMap(({ file, name }) => storeMethods(readFileSync(file, "utf8"), name));
  // A parse that finds nothing would pass every time.
  assert.ok(methods.length >= 20, `found only ${methods.length} store methods: ${methods.join(", ")}`);
  const suite = readFileSync(REAL_SUITE, "utf8");
  assert.deepEqual(missingCases(methods, suite, NO_REAL_CASE_ON_PURPOSE), []);
  // An entry for a method that no longer exists, or that now has a case, is stale.
  const stale = [...NO_REAL_CASE_ON_PURPOSE.keys()].filter(
    (method) => !methods.includes(method) || missingCases([method], suite, new Map()).length === 0,
  );
  assert.deepEqual(stale, []);
});

test("the real-Postgres check reads the interface and catches a method with no case", () => {
  const source = `export type X = 1;
export interface S extends T {
  one(a: string): Promise<void>;
  /** two */
  two(
    a: string,
  ): Promise<void>;
  three: number;
}
export interface Other {
  four(): void;
}`;
  assert.deepEqual(storeMethods(source, "S"), ["one", "two"]);
  assert.deepEqual(missingCases(["one", "two"], "await store.one(x);", new Map()), ["two"]);
  assert.deepEqual(missingCases(["one", "two"], "await store.one(x); await s.two(y);", new Map()), []);
  assert.deepEqual(missingCases(["one", "two"], "await store.one(x); // two( is not a call", new Map()), ["two"]);
  assert.deepEqual(missingCases(["one", "two"], "await store.one(x);", new Map([["two", "why"]])), []);
});
