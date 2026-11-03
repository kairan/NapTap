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

test("secondary text has two roles, meta at 13px and chip labels at 12px", () => {
  assert.equal(tokenPx("--sky-fs-meta"), 13);
  assert.equal(tokenPx("--sky-fs-chip"), 12);
});

test("nothing on the Sky screens is set below 12px", () => {
  const sizes = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 0);
  assert.deepEqual(
    sizes.filter((size) => size < 12),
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
  // A field's hint is faint by default (0.5); with more contrast it comes up too.
  assert.match(block[1], /\.sky-ed-input::placeholder \{\n    opacity: 0\.85;/);
});

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?:^|\\n)${escaped} \\{\\n([\\s\\S]*?)\\n\\}`));
  assert.ok(match, `${selector} rule`);
  return match[1];
}

test("the tab bar and what clears it add the home indicator's height", () => {
  assert.match(css, /--sky-safe:\s*env\(safe-area-inset-bottom/);
  assert.match(rule(".sky-nav"), /bottom: calc\(12px \+ var\(--sky-safe\)\)/);
  assert.match(rule(".sky-scroll"), /margin-bottom: calc\(84px \+ var\(--sky-safe\)\)/);
  assert.match(rule(".sky-dock-inset"), /padding-bottom: calc\(92px \+ var\(--sky-safe\)\)/);
});

test("the week strip draws no sun or moon on the hour numbers", () => {
  // They sat between the hour labels and ran into them; the shaded night already says which
  // half of the day is which.
  const strip = readFileSync(path.join(process.cwd(), "src/daybook/day-strip.tsx"), "utf8");
  assert.doesNotMatch(strip, /daybook-strip-phase/);
});

test("every event type icon has its own colour", async () => {
  const { EVENT_ICONS } = await import("./types.ts");
  const daybookCss = readFileSync(path.join(process.cwd(), "src/daybook/daybook.css"), "utf8");
  for (const icon of EVENT_ICONS) {
    assert.match(daybookCss, new RegExp(`--daybook-icon-${icon}:`), icon);
    assert.match(daybookCss, new RegExp(`--tone: var\\(--daybook-icon-${icon}\\)`), icon);
  }
});

test("every running stop button gets the stop disc, the Dia live button included", () => {
  // LogButton glyph="stop" is drawn on .sky-btn buttons and on the live row's own button.
  assert.match(css, /\.sky :is\(button\.sky-btn, \.sky-live > button\)\[data-running\] \.log-timer-glyph \{/);
  assert.match(css, /\.sky \.sky-live > button\[data-running\] \{\n  --stop-ink: #fff;/);
});

test("rows useSideScroll moves fade their hidden edges and show a scrollbar to a mouse", () => {
  for (const row of ["sky-b-week", "sky-wk-filters"]) {
    assert.match(css, new RegExp(`:is\\([^)]*\\.${row}[^)]*\\)\\[data-more-end\\]`), row);
    assert.match(css, new RegExp(`\\.${row}::-webkit-scrollbar-thumb`), row);
  }
});
