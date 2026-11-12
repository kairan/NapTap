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
// Limits: fields are the `<input>`, `<textarea>` and `<select>` tags in src/**/*.tsx (not
// checkboxes, radios or hidden inputs); their classes come from a plain `className="..."`. A rule
// counts when the last part of one of its selectors names a field tag or one of those classes.
// A size given as a custom property counts as that property's px value.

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

function fontSizes(body: string, css: string): number[] {
  const sizes: number[] = [];
  for (const m of body.matchAll(/font-size:\s*([^;]+)/g)) {
    const value = m[1].trim();
    const px = value.match(/^(\d+(?:\.\d+)?)px$/);
    const custom = value.match(/^var\((--[\w-]+)\)$/);
    if (px) sizes.push(Number(px[1]));
    else if (custom) sizes.push(customPx(css, custom[1]) ?? 0);
  }
  for (const m of body.matchAll(/(?:^|[;\s])font:\s*[^;]*?(\d+(?:\.\d+)?)px/g)) {
    sizes.push(Number(m[1]));
  }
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
});
