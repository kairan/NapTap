import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/daybook/sky.css"), "utf8");

function tokenPx(name: string): number {
  const match = css.match(new RegExp(`${name}:\\s*(\\d+(?:\\.\\d+)?)px`));
  assert.ok(match, `${name} is declared`);
  return Number(match[1]);
}

test("secondary text has two roles, meta at 14px and chip labels at 13px", () => {
  assert.equal(tokenPx("--sky-fs-meta"), 14);
  assert.equal(tokenPx("--sky-fs-chip"), 13);
});

test("nothing on the Sky screens is set below 13px", () => {
  const sizes = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 0);
  assert.deepEqual(
    sizes.filter((size) => size < 13),
    [],
  );
});

test("a more-contrast preference strengthens the glass, its borders and the dimmed text", () => {
  const block = css.match(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}\n/);
  assert.ok(block, "prefers-contrast: more block");
  assert.match(block[1], /\.sky-glass/);
  assert.match(block[1], /border-color: rgba\(255, 255, 255, 0\.72\)/);
  assert.match(block[1], /\.sky-muted/);
  assert.match(block[1], /opacity: 1/);
});
