import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { CATALOG } from "@/naptap/design/catalog.ts";

// A new component goes on /design (AGENTS.md, Design): every file in src/naptap/ui that exports a
// component is the source of a card in design/catalog.ts, so DESIGN.md and the board show it.
// A file that draws nothing is listed here with the reason.
const DRAWS_NOTHING = new Map<string, string>([
  ["src/naptap/ui/flip-tap.tsx", "the double-tap guard: behaviour, no markup of its own"],
]);

const COMPONENT_FILES = readdirSync("src/naptap/ui")
  .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
  .map((file) => `src/naptap/ui/${file}`)
  .filter((path) => /^export function [A-Z]/m.test(readFileSync(join(process.cwd(), path), "utf8")));

test("every component in src/naptap/ui has a card on /design (R17)", () => {
  const sources = new Set<string>(CATALOG.flatMap((entry) => entry.source));
  assert.deepEqual(
    COMPONENT_FILES.filter((path) => !sources.has(path) && !DRAWS_NOTHING.has(path)),
    [],
  );
});

test("a file listed as drawing nothing still exists and still has no card", () => {
  const sources = new Set<string>(CATALOG.flatMap((entry) => entry.source));
  for (const path of DRAWS_NOTHING.keys()) {
    assert.ok(COMPONENT_FILES.includes(path), path);
    assert.ok(!sources.has(path), path);
  }
});
