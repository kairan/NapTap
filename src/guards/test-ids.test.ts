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

test("every data-testid in app code is queried by a test", () => {
  const app = files(join(ROOT, "src")).filter((file) => file.endsWith(".tsx") && !isTest(file));
  const tests = [...files(join(ROOT, "src")).filter(isTest), ...files(join(ROOT, "e2e"))]
    .map((file) => readFileSync(join(ROOT, file), "utf8"))
    .join("\n");
  const ids = app.flatMap((file) =>
    [...readFileSync(join(ROOT, file), "utf8").matchAll(/data-testid=(?:"([^"]+)"|\{"([^"]+)"\})/g)].map(
      (m) => ({ file, id: m[1] ?? m[2] }),
    ),
  );
  assert.ok(ids.length > 0, "found no data-testid at all: the pattern above no longer matches the code");
  assert.deepEqual(
    ids.filter(({ id }) => !tests.includes(`"${id}"`) && !tests.includes(`'${id}'`) && !tests.includes(`=${id}]`)),
    [],
  );
});

test("a computed data-testid is not used, so the rule above sees every id", () => {
  const app = files(join(ROOT, "src")).filter((file) => file.endsWith(".tsx") && !isTest(file));
  const computed = app.filter((file) => /data-testid=\{(?!")/.test(readFileSync(join(ROOT, file), "utf8")));
  assert.deepEqual(computed, []);
});
