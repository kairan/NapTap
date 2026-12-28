import { readFileSync } from "node:fs";
import { readStylesheets, resolveTokens } from "@/naptap/stylesheets.ts";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "vitest";

// Rules are stated in the values a parent sees, so tokens are read through to their values.
const css = resolveTokens(readStylesheets());

function tokenPx(name: string): number {
  const match = css.match(new RegExp(`${name}:\\s*(\\d+(?:\\.\\d+)?)px`));
  assert.ok(match, `${name} is declared`);
  return Number(match[1]);
}

test("secondary text has two roles, meta at 13px and chip labels at 12px", () => {
  assert.equal(tokenPx("--naptap-fs-meta"), 13);
  assert.equal(tokenPx("--naptap-fs-chip"), 12);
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
  assert.match(block[1], /\.naptap-glass/);
  assert.match(block[1], /border-color: rgba\(255, 255, 255, 0\.72\)/);
  assert.match(block[1], /\.naptap-muted/);
  assert.match(block[1], /opacity: 1/);
  // A field's hint is faint by default (0.5); with more contrast it comes up too.
  assert.match(block[1], /\.naptap-edit-input::placeholder \{\n    opacity: 0\.85;/);
});

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?:^|\\n)${escaped} \\{\\n([\\s\\S]*?)\\n\\}`));
  assert.ok(match, `${selector} rule`);
  return match[1];
}

test("the tab bar and what clears it add the home indicator's height", () => {
  assert.match(css, /--naptap-safe:\s*env\(safe-area-inset-bottom/);
  assert.match(rule(".naptap-nav"), /bottom: calc\(12px \+ var\(--naptap-safe\)\)/);
  assert.match(rule(".naptap-scroll"), /margin-bottom: calc\(84px \+ var\(--naptap-safe\)\)/);
  assert.match(rule(".naptap-dock-inset"), /padding-bottom: calc\(92px \+ var\(--naptap-safe\)\)/);
});

test("every activity icon sits on a rounded square, never a circle", () => {
  const boxes = [".naptap-tile-icon", ".naptap-item-icon", ".naptap-live-icon", ".naptap-edit-icon", ".naptap-reminders-row-tile", ".naptap-glyph-row", ".naptap-glyph-tile"];
  for (const box of boxes) {
    const body = rule(box);
    const px = (side: string) => {
      const [, size, unit] = body.match(new RegExp(`(?:^|\\n)\\s*${side}: ([\\d.]+)(px|rem);`)) ?? [];
      assert.ok(size, `${box} ${side}`);
      return Number(size) * (unit === "rem" ? 16 : 1);
    };
    // A radius of half the side, 50% or a pill draws a circle.
    assert.equal(px("width"), px("height"), box);
    assert.ok(px("border-radius") < px("width") * 0.4, box);
  }
});

test("a sleep's glyph draws no box of its own on a tile", () => {
  // Its tint names three classes, so it beats the rules that clear every other glyph on a tile.
  const [, tiles = "", body = ""] =
    css.match(/\n\.naptap :is\(([^)]*)\) \.naptap-glyph-sleep:is\(\.is-nap, \.is-night\) \{\n([\s\S]*?)\n\}/) ?? [];
  assert.match(body, /background: transparent;/);
  assert.deepEqual(tiles.split(", ").sort(), [".naptap-edit-icon", ".naptap-item-icon", ".naptap-live-icon"]);
});

test("the week strip draws no sun or moon on the hour numbers", () => {
  // They sat between the hour labels and ran into them; the shaded night already says which
  // half of the day is which.
  const strip = readFileSync(path.join(process.cwd(), "src/naptap/day/day-strip.tsx"), "utf8");
  assert.doesNotMatch(strip, /naptap-strip-phase/);
});

test("every event type icon has its own colour", async () => {
  const { EVENT_ICONS } = await import("@/naptap/domain/types.ts");
  const tokensCss = readStylesheets();
  for (const icon of EVENT_ICONS) {
    assert.match(tokensCss, new RegExp(`--naptap-icon-${icon}:`), icon);
    assert.match(tokensCss, new RegExp(`--tone: var\\(--naptap-icon-${icon}\\)`), icon);
  }
});

// OKLab, where a distance reads as a difference the eye sees, unlike raw RGB steps.
function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

test("no two event type icon tones look alike on the Semana strip", () => {
  const tokensCss = readStylesheets();
  const tones = [...tokensCss.matchAll(/--naptap-icon-([a-z]+): (#[0-9a-f]{6});/g)].map(
    ([, name, hex]) => ({ name, lab: oklab(hex) }),
  );
  const close: string[] = [];
  for (let i = 0; i < tones.length; i += 1) {
    for (let j = i + 1; j < tones.length; j += 1) {
      const [a, b] = [tones[i], tones[j]];
      if (Math.hypot(...a.lab.map((v, k) => v - b.lab[k])) < 0.03) close.push(`${a.name}/${b.name}`);
    }
  }
  assert.deepEqual(close, []);
});

test("every event type colour has its swatch colour and a name", async () => {
  const { EVENT_COLORS } = await import("@/naptap/domain/types.ts");
  const { colorLabel } = await import("./event-color.ts");
  const skyCss = resolveTokens(readStylesheets());
  const labels = { pt: new Set<string>(), en: new Set<string>() };
  for (const color of EVENT_COLORS) {
    if (color !== "white") {
      assert.match(skyCss, new RegExp(`\\.naptap-color-${color} \\{ --cc: oklch\\(`), color);
    }
    for (const locale of ["pt", "en"] as const) {
      const label = colorLabel(locale, color);
      assert.ok(label && !label.includes("{"), `${locale} ${color}`);
      labels[locale].add(label);
    }
  }
  // Every swatch is read out by its own name.
  assert.equal(labels.pt.size, EVENT_COLORS.length);
  assert.equal(labels.en.size, EVENT_COLORS.length);
});

test("every amount unit has its own short name in both languages", async () => {
  const { AMOUNT_UNITS } = await import("@/naptap/domain/types.ts");
  const { t } = await import("@/naptap/i18n.ts");
  for (const locale of ["pt", "en"] as const) {
    const names = AMOUNT_UNITS.map((unit) => t(locale, `unit.${unit}`));
    assert.ok(names.every(Boolean), locale);
    assert.equal(new Set(names).size, AMOUNT_UNITS.length, locale);
  }
  assert.equal(t("pt", "unit.tsp"), "c. de chá");
});

test("every running stop button gets the stop disc, the Dia live button included", () => {
  // LogButton glyph="stop" is drawn on .naptap-button buttons and on the live card's own button.
  assert.match(css, /\.sky :is\(button\.naptap-button, \.naptap-live-stop\)\[data-running\] \.log-timer-glyph \{/);
  assert.match(css, /\.sky button\.naptap-live-stop\[data-running\] \{\n  --stop-ink: #fff(?:fff)?;/);
});

test("a running button's pulse is drawn at the button's edge, not around its label", () => {
  const pulsing = [...css.matchAll(/\n([^\n{}]+) \{[^{}]*animation(?:-name)?: log-alive/g)].map(([, selector]) => selector);
  assert.deepEqual(pulsing, [".log-press[data-log-alive]::after", ".sky.sky-night .log-press[data-log-alive]::after"]);
  assert.match(rule(".log-press[data-log-alive]::after"), /inset: 0;\n\s*border-radius: inherit;/);
  // Reduced motion names the same element, or the pulse would keep running.
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n {2}\.sky \.log-press\[data-log-alive\]::after,/);
});

test("rows useSideScroll moves fade their hidden edges and show a scrollbar to a mouse", () => {
  for (const row of ["naptap-journal-week", "naptap-week-filters"]) {
    assert.match(css, new RegExp(`:is\\([^)]*\\.${row}[^)]*\\)\\[data-more-end\\]`), row);
    assert.match(css, new RegExp(`\\.${row}::-webkit-scrollbar-thumb`), row);
  }
});

test("a flicked wheel rolls on and lands on a number, rather than stopping at the next one", () => {
  assert.match(rule(".naptap-wheel"), /scroll-snap-type: y mandatory/);
  // iOS Safari honours scroll-snap-stop: always to the letter: a flick moves one number.
  assert.doesNotMatch(css, /scroll-snap-stop:\s*always/);
});
