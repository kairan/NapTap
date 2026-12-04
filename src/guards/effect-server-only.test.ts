import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "vitest";

// ADR 0004: `effect` is imported only by the files on this list, and each of them imports
// `server-only`. A folder is not enough: tokens.ts and store.ts do not import it and are reached
// from client modules. A file joins the list in the PR that says which routes then load `effect`.
const ALLOWED = [
  "src/backup/server/backup-api.ts",
  "src/server/cleanup.ts",
  "src/server/respond.ts",
  "src/server/services.ts",
  "src/server/session-api.ts",
  "src/server/verify-api.ts",
  "src/inbox/server/inbox-api.ts",
  "src/reminders/server/reminders-api.ts",
];
const SRC = join(process.cwd(), "src");
const EFFECT_IMPORT = /(?:from\s+|import\s*\(\s*|import\s+|require\(\s*)["']effect(?:\/[^"']*)?["']/;
const SERVER_ONLY = /^import\s+["']server-only["'];?$/m;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mts)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

const importers = sourceFiles(SRC)
  .map((file) => relative(process.cwd(), file))
  .filter((file) => EFFECT_IMPORT.test(readFileSync(file, "utf8")));

test("only the listed server files import effect", () => {
  assert.deepEqual(
    importers.filter((file) => !ALLOWED.includes(file)),
    [],
  );
});

test("every file that imports effect also imports server-only", () => {
  for (const file of importers) {
    assert.ok(SERVER_ONLY.test(readFileSync(file, "utf8")), `${file} imports effect without server-only`);
  }
});

test("the list is not stale: each listed file still imports effect", () => {
  assert.deepEqual(
    ALLOWED.filter((file) => !importers.includes(file)),
    [],
  );
});
