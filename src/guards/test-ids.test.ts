import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "vitest";

// A data-testid exists for a test to find the element. One that no test queries marks UI that
// shipped untested: in the agent-text eval (December 2026) every run that added a card with its
// testid but no component or screen test for it was caught by this rule, and no other run was.

const ROOT = process.cwd();

function files(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files(path, out);
    else out.push(relative(ROOT, path));
  }
  return out;
}

const isTest = (file: string) => /\.test\.tsx?$/.test(file);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether a test file queries `id`: a `data-testid=` selector, a `*ByTestId(…)` call, or, in a
 * file with its own selector helper (`q = (id) => …[data-testid="${id}"]`), the id as a string. */
function queries(source: string, id: string): boolean {
  const quoted = `["'\`]${escape(id)}["'\`]`;
  if (new RegExp(`data-testid=\\\\?["']?${escape(id)}["'\\]\\\\]`).test(source)) return true;
  if (new RegExp(`TestId\\(\\s*${quoted}`).test(source)) return true;
  return /data-testid=\\?["']?\$\{/.test(source) && new RegExp(quoted).test(source);
}

const appFiles = () => files(join(ROOT, "src")).filter((file) => file.endsWith(".tsx") && !isTest(file));

test("every data-testid in app code is queried by a test", () => {
  // The screenshot run looks at every screen and asserts nothing, and the guards (this file
  // among them) test the codebase, not the screens, so neither counts.
  const tests = [...files(join(ROOT, "src")).filter(isTest), ...files(join(ROOT, "e2e"))]
    .filter((file) => file !== "e2e/screenshots.spec.ts" && !file.startsWith("src/guards/"))
    .map((file) => readFileSync(join(ROOT, file), "utf8"));
  const ids = appFiles().flatMap((file) =>
    [...readFileSync(join(ROOT, file), "utf8").matchAll(/data-testid=(?:"([^"]+)"|'([^']+)'|\{["'`]([^"'`$]+)["'`]\})/g)].map(
      (m) => ({ file, id: m[1] ?? m[2] ?? m[3] }),
    ),
  );
  assert.ok(ids.length > 0, "found no data-testid at all: the pattern above no longer matches the code");
  assert.deepEqual(
    ids.filter(({ id }) => !tests.some((source) => queries(source, id))),
    [],
  );
});

test("a computed data-testid is not used, so the rule above sees every id", () => {
  const computed = appFiles().filter((file) =>
    /data-testid=\{(?!["'`][^"'`$]+["'`]\})/.test(readFileSync(join(ROOT, file), "utf8")),
  );
  assert.deepEqual(computed, []);
});

test("the query check tells a selector from a mention", () => {
  assert.ok(queries(`document.querySelector('[data-testid="example-card"]')`, "example-card"));
  assert.ok(queries(`screen.getByTestId("example-card")`, "example-card"));
  assert.ok(queries('const q = (id) => c.querySelector(`[data-testid="${id}"]`);\nq("example-card");', "example-card"));
  assert.ok(!queries(`expect(label).toBe("example-card")`, "example-card"));
  assert.ok(!queries(`querySelector('[data-testid="example-card-2"]')`, "example-card"));
});
