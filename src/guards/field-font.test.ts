import assert from "node:assert/strict";
import { readStylesheets } from "@/naptap/stylesheets.ts";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";

// iOS zooms the page in when a field under 16px takes focus, and does not always zoom back. In a
// modal sheet the zoom left taps landing outside the sheet: each one read as a tap on the
// backdrop, Guardar and Descartar flipped the sheet to its discard question and back, and the
// parent could neither save nor leave. So every field a parent types or picks in is 16px or more.
//
// One base rule sets 16px on the field tags themselves, so a field never inherits a smaller size
// from its parent (a `font-size` on a wrapper does not reach a field that has its own). Then no
// rule that styles a field may make it smaller, or hand it back to its parent with a `font`
// shorthand that names no size.
//
// Limits: fields are the `<input>`, `<textarea>` and `<select>` tags in src/**/*.tsx (not
// checkboxes, radios or hidden inputs); their classes come from a plain `className="..."`. A rule
// counts when the last part of one of its selectors names a field tag or one of those classes;
// rules inside @media and other at-rules are read too. A size given as a custom property counts as
// that property's px value, and rem as 16px (the root). An em or % size follows the parent, which
// may be smaller, so on a field it counts as 0: size fields in px or rem.

const NOT_TYPED = /type="(checkbox|radio|hidden)"/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith(".tsx") && !path.endsWith(".test.tsx")) out.push(path);
  }
  return out;
}

function fieldClasses(): Set<string> {
  const classes = new Set<string>();
  for (const file of walk(join(process.cwd(), "src"))) {
    const source = readFileSync(file, "utf8");
    for (const tag of source.matchAll(/<(?:input|textarea|select)\b[^>]*?\/?>/g)) {
      if (NOT_TYPED.test(tag[0])) continue;
      const className = tag[0].match(/className="([^"]+)"/);
      for (const name of className?.[1].split(/\s+/) ?? []) classes.add(name);
    }
  }
  return classes;
}

function rules(css: string): { selector: string; body: string }[] {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  // Innermost blocks only, so a rule inside @media is read as itself.
  return [...plain.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].trim(),
    body: m[2],
  }));
}

function customPx(css: string, name: string): number | null {
  const match = css.match(new RegExp(`${name}:\\s*(\\d+(?:\\.\\d+)?)px`));
  return match ? Number(match[1]) : null;
}

function px(value: string, css: string): number | null {
  if (/\d(?:em\b|%)/i.test(value)) return 0;
  const length = value.match(/(?:^|\s)(\d*\.?\d+)(px|rem)\b/);
  if (length) return Number(length[1]) * (length[2] === "px" ? 1 : 16);
  const custom = value.match(/var\((--[\w-]+)\)/);
  return custom ? (customPx(css, custom[1]) ?? 0) : null;
}

/** The sizes a rule gives, in px. A `font` shorthand with no size and no `font-size` after it
 * inherits the parent's, which counts as 0: it undoes the base rule. */
function fontSizes(body: string, css: string): number[] {
  const sizes: number[] = [];
  let inherits = false;
  for (const m of body.matchAll(/(?:^|[;{\s])(font-size|font):\s*([^;]+)/g)) {
    // In the shorthand, what follows a slash is the line height, not the size.
    const value = m[1] === "font" ? m[2].replace(/\/\s*\S+/, "") : m[2];
    const size = px(value.trim(), css);
    if (size !== null) {
      sizes.push(size);
      inherits = false;
    } else if (m[1] === "font") {
      inherits = true;
    }
  }
  if (inherits) sizes.push(0);
  return sizes;
}

function namesField(selector: string, classes: Set<string>): boolean {
  return selector.split(",").some((one) => {
    const last = one.trim().split(/[\s>+~]+/).pop() ?? "";
    const bare = last.replace(/::?[\w-]+(\([^)]*\))?/g, "");
    if (/^(input|textarea|select)\b/.test(bare)) return !/type="?(checkbox|radio)/.test(bare);
    return [...bare.matchAll(/\.([\w-]+)/g)].some((m) => classes.has(m[1]));
  });
}

test("a field a parent types or picks in is never under 16px, so iOS does not zoom on it", () => {
  const css = readStylesheets();
  const base = rules(css).find(({ selector }) => /^input,\s*textarea,\s*select$/.test(selector));
  assert.ok(base, "the base rule names input, textarea and select");
  assert.deepEqual(fontSizes(base.body, css), [16]);
  const classes = fieldClasses();
  assert.ok(classes.has("naptap-edit-input"), "the guard finds the fields' classes");
  const small: string[] = [];
  let seen = 0;
  for (const { selector, body } of rules(css)) {
    if (!namesField(selector, classes)) continue;
    for (const size of fontSizes(body, css)) {
      seen += 1;
      if (size < 16) small.push(`${selector}: ${size}px`);
    }
  }
  assert.ok(seen > 0, "the guard reads the fields' font sizes");
  assert.deepEqual(small, []);
});

test("the field guard sees a small size on a field class, a field tag and a custom property", () => {
  const css = ":root { --x: 13px; }";
  const classes = new Set(["naptap-f"]);
  assert.ok(namesField(".sky .naptap-f", classes));
  assert.ok(namesField(".naptap-note textarea:focus-visible", classes));
  assert.ok(!namesField(".naptap-f-label span", classes));
  assert.deepEqual(fontSizes("font-size: var(--x);", css), [13]);
  assert.deepEqual(fontSizes("font: 600 14px/1 sans-serif;", css), [14]);
  assert.deepEqual(fontSizes("font: inherit; font-size: 16px;", css), [16]);
  assert.deepEqual(fontSizes("font-size: 0.875rem;", css), [14]);
  assert.deepEqual(fontSizes("font-size: 1em;", css), [0]);
  assert.deepEqual(fontSizes("font-size: 100%;", css), [0]);
  assert.deepEqual(fontSizes("font-size: 1EM;", css), [0]);
  assert.deepEqual(fontSizes("font: 16px/1.5em system-ui;", css), [16]);
  assert.deepEqual(fontSizes("font: inherit; font-weight: 600;", css), [0]);
  const nested = rules("@media (max-width: 400px) {\n  .naptap-f {\n    font-size: 14px;\n  }\n}");
  assert.deepEqual(nested, [{ selector: ".naptap-f", body: "\n    font-size: 14px;\n  " }]);
});
