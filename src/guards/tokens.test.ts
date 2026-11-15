import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "vitest";
import { STYLESHEETS } from "@/naptap/stylesheets.ts";

// tokens.css is the one place a colour, a type size, a radius, a space, a shadow or a motion value
// is written (DESIGN.md, "Tokens"). Every other stylesheet reads them through var(), so a value
// changes in one place and an agent building a screen picks from a named set instead of inventing
// a near miss. This test refuses a literal of those kinds anywhere else, and keeps the token file
// honest: every var(--naptap-*) a sheet or a component reads is defined, and every token is read.
//
// Limits: declarations are read with a regex over comment-stripped CSS (no nesting in this
// codebase). Widths, heights, positions, z-index and opacity are not tokens and are not checked.
// In components (.ts and .tsx), a colour literal or a px type size in a Tailwind arbitrary value is
// refused, and so is any literal in a style={{ … }} object that a stylesheet could not write; other
// arbitrary values (a max width) and computed styles (a position from the clock) are layout.

const ROOT = process.cwd();
const TOKENS = "src/naptap/tokens.css";
// The /design board's sheet is not in STYLESHEETS (only its page imports it, not the layout),
// but it is held to the same rule: it lays out the board with tokens, never with literals.
const DESIGN_SHEET = "src/naptap/design/design.css";
const SHEETS = [...STYLESHEETS.filter((file) => file !== TOKENS), "src/app/globals.css", DESIGN_SHEET];

const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path)) out.push(path);
  }
  return out;
}

function declarations(css: string): { prop: string; value: string }[] {
  return [...stripComments(css).matchAll(/([-\w]+)\s*:\s*([^;{}]+)(?=[;}])/g)].map((m) => ({
    prop: m[1].toLowerCase(),
    value: m[2].trim(),
  }));
}

/** The value with every var(...) taken out, innermost first, so what is left is literal. */
function withoutVars(value: string): string {
  let out = value;
  for (let previous = ""; previous !== out; ) {
    previous = out;
    out = out.replace(/var\([^()]*\)/g, "");
  }
  return out;
}

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/i;

/** What in this declaration should have been a token, or null. */
export function literalIn(prop: string, value: string): string | null {
  const rest = withoutVars(value);
  // A custom property may hold a colour only when it reads one (--c: var(--naptap-white)).
  if (COLOUR.test(rest)) return `colour in ${prop}: ${value}`;
  // color-mix weights (26%) and calc multipliers are proportions, not values.
  const bare = rest.replace(/\b\d*\.?\d+%/g, "").replace(/calc\(\s*-1\s*\*\s*\)/g, "");
  const hasNumber = (pattern: RegExp) => pattern.test(bare.replace(/(^|[\s,(])0(?=$|[\s,)])/g, "$1"));
  if (/^(font-size|font-weight|line-height|letter-spacing)$/.test(prop) && hasNumber(/\d/)) {
    return `type value in ${prop}: ${value}`;
  }
  if (prop === "font-family" && !/^(inherit|var\()/.test(value)) return `font family: ${value}`;
  if (/^border(-[a-z]+)*-radius$/.test(prop) && hasNumber(/\d/)) return `radius: ${value}`;
  if (/^(padding|margin|scroll-padding)(-[a-z]+)*$|^(row-|column-)?gap$/.test(prop) && hasNumber(/\d(px|r?em)\b/)) {
    return `space in ${prop}: ${value}`;
  }
  if (/^(box|text)-shadow$/.test(prop) && hasNumber(/\d/)) return `shadow: ${value}`;
  if (/^(transition|animation)(-[a-z]+)*$/.test(prop) && (/\d(ms|s)\b/.test(bare) || /cubic-bezier\(/.test(bare))) {
    return `motion in ${prop}: ${value}`;
  }
  if (/backdrop-filter$/.test(prop) && /\d/.test(bare)) return `material: ${value}`;
  return null;
}

test("no stylesheet but tokens.css writes a colour, type, radius, space, shadow or motion value", () => {
  const found = SHEETS.flatMap((file) =>
    declarations(read(file))
      .map(({ prop, value }) => literalIn(prop, value))
      .filter((hit): hit is string => hit !== null)
      .map((hit) => `${file}: ${hit}`),
  );
  assert.deepEqual(found, []);
});

test("the literal check sees each kind and lets tokens through", () => {
  assert.match(literalIn("color", "#fff") ?? "", /colour/);
  assert.match(literalIn("background", "linear-gradient(red, rgba(0, 0, 0, 0.2))") ?? "", /colour/);
  assert.match(literalIn("--c", "oklch(70% 0.1 20)") ?? "", /colour/);
  assert.match(literalIn("font-size", "14px") ?? "", /type/);
  assert.match(literalIn("font-weight", "600") ?? "", /type/);
  assert.match(literalIn("border-radius", "12px") ?? "", /radius/);
  assert.match(literalIn("padding", "var(--naptap-space-8) 12px") ?? "", /space/);
  assert.match(literalIn("margin-top", "calc(4px + var(--naptap-safe))") ?? "", /space/);
  assert.match(literalIn("box-shadow", "0 2px 8px var(--naptap-black-a35)") ?? "", /shadow/);
  assert.match(literalIn("transition", "opacity 0.2s") ?? "", /motion/);
  assert.match(literalIn("animation", "x var(--naptap-duration-200) cubic-bezier(0, 0, 1, 1)") ?? "", /motion/);
  assert.ok(literalIn("color", "var(--naptap-white)") === null);
  assert.ok(literalIn("background", "color-mix(in srgb, var(--tone) 26%, transparent)") === null);
  assert.ok(literalIn("margin", "calc(-1 * var(--naptap-space-13)) 0 0 auto") === null);
  assert.ok(literalIn("box-shadow", "0 0 0 var(--naptap-ring-width) color-mix(in srgb, var(--c) 28%, transparent)") === null);
  assert.ok(literalIn("letter-spacing", "0") === null);
  assert.ok(literalIn("width", "46px") === null);
});

test("tokens.css holds tokens only: one :root block of custom properties", () => {
  const css = stripComments(read(TOKENS));
  assert.deepEqual([...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()), [":root"]);
  for (const { prop } of declarations(css)) assert.ok(prop.startsWith("--"), prop);
});

const components = walk(join(ROOT, "src")).map((path) => ({ file: relative(ROOT, path), source: readFileSync(path, "utf8") }));

/**
 * The source with its comments taken out, since a comment may quote a value (`rgba(255, 255, 255,
 * 0.72)` in a doc comment) and code may not. Strings are stepped over whole, so a `//` inside one
 * (a URL, 'see // docs') neither ends the line nor hides what follows it.
 */
export function stripCodeComments(source: string): string {
  let out = "";
  for (let i = 0; i < source.length; ) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < source.length && source[j] !== ch && !(ch !== "`" && source[j] === "\n")) j += source[j] === "\\" ? 2 : 1;
      out += source.slice(i, j + 1);
      i = j + 1;
    } else if (source.startsWith("//", i)) {
      while (i < source.length && source[i] !== "\n") i++;
    } else if (source.startsWith("/*", i)) {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}
const COMPONENT_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\([^)]*\)|\btext-\[\d+(?:\.\d+)?(?:px|rem)\]/g;

test("components write no colour or type size of their own", () => {
  const found = components
    .filter(({ file }) => file !== "src/app/layout.tsx" && !file.startsWith("src/guards/"))
    .flatMap(({ file, source }) =>
      [...stripCodeComments(source).matchAll(COMPONENT_LITERAL)].map((m) => `${file}: ${m[0]}`),
    );
  assert.deepEqual(found, []);
});

// React reads a bare number as px, except on these.
const UNITLESS = new Set(["font-weight", "line-height", "opacity", "z-index", "flex", "flex-grow", "flex-shrink", "order"]);

/**
 * The literal values in a source's style={{ … }} objects, as CSS declarations. A value that is
 * computed, or held in a variable (`style={{ top, height }}`, `style={box}`), is not seen: a text
 * scan cannot know what the variable holds, so that stays a review item.
 */
export function styleDeclarations(source: string): { prop: string; value: string }[] {
  const out: { prop: string; value: string }[] = [];
  for (const start of [...source.matchAll(/style=\{\s*\{/g)].map((m) => m.index + m[0].length)) {
    let depth = 0;
    let end = start;
    for (; end < source.length; end++) {
      const ch = source[end];
      if (ch === "{" || ch === "(" || ch === "[") depth++;
      else if (ch === "}" || ch === ")" || ch === "]") {
        if (depth === 0) break;
        depth--;
      }
    }
    const body = source.slice(start, end);
    // Top-level `key: value` pairs; a value that is not a plain literal is computed, so not checked.
    for (const m of body.matchAll(/(?:^|,)\s*["']?([\w-]+)["']?\s*:\s*("[^"]*"|'[^']*'|`[^`$]*`|-?\d*\.?\d+)\s*(?=,|$)/g)) {
      const prop = m[1].startsWith("--") ? m[1] : m[1].replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      const raw = m[2];
      const value = /^["'`]/.test(raw) ? raw.slice(1, -1) : UNITLESS.has(prop) ? raw : `${raw}px`;
      out.push({ prop, value });
    }
  }
  return out;
}

test("components write no token value in an inline style either", () => {
  const found = components
    .filter(({ file }) => file.endsWith(".tsx") && !file.startsWith("src/guards/"))
    .flatMap(({ file, source }) =>
      styleDeclarations(stripCodeComments(source))
        .map(({ prop, value }) => literalIn(prop, value))
        .filter((hit): hit is string => hit !== null)
        .map((hit) => `${file}: ${hit}`),
    );
  assert.deepEqual(found, []);
});

test("the inline-style check reads literals and lets computed values through", () => {
  const hits = (source: string) =>
    styleDeclarations(source)
      .map(({ prop, value }) => literalIn(prop, value))
      .filter((hit) => hit !== null);
  assert.equal(hits(`<b style={{ color: "#fff", fontSize: 14, padding: "8px 12px" }} />`).length, 3);
  assert.equal(hits(`<b style={{ borderRadius: '12px', boxShadow: \`0 2px 8px black\`, fontWeight: 600 }} />`).length, 3);
  assert.deepEqual(hits(`<b style={{ left: minutePercent(hour * 60), width: \`\${bar}%\`, top: 12, fontSize: v(token) }} />`), []);
  assert.deepEqual(hits(`<b style={{ "--naptap-rise-index": 2, opacity: 0.5 }} />`), []);
  // The object may open on the next line, and carry a cast (track-marks.tsx).
  assert.equal(hits(`<b style={\n  {\n    top,\n    fontSize: 14,\n    "--reach": \`\${x}px\`,\n  } as CSSProperties\n} />`).length, 1);
});

test("the component check sees every colour form, and not one in a comment", () => {
  const hits = (source: string) => [...stripCodeComments(source).matchAll(COMPONENT_LITERAL)].map((m) => m[0]);
  assert.deepEqual(hits(`const a = "#fff"; const b = "#ffffff80"; const c = "hsl(0 0% 100%)"; const d = "text-[11px]";`), ["#fff", "#ffffff80", "hsl(0 0% 100%)", "text-[11px]"]);
  assert.deepEqual(hits(`// rgba(255, 255, 255, 0.72)\n/** oklch(1 0 0) */\nconst url = "https://x.test/a";`), []);
  // A // inside a string is not a comment: what follows it on the line is still read.
  assert.deepEqual(hits(`const hint = 'see // docs'; const bad = "#abc123";`), ["#abc123"]);
  assert.deepEqual(hits("const u = `a // b`; const c = 'rgb(1, 2, 3)'; // #fff"), ["rgb(1, 2, 3)"]);
});

// Tailwind's own scale is a second set of values. Sky components take type, space and radius from
// tokens.css through their naptap-* class; layout utilities (flex, absolute, w-full) stay fine. The
// shadcn button keeps its library classes: it styles the one shadcn control on Conta.
const TAILWIND_VALUE = /(?<![\w-])-?(?:text-(?:xs|sm|base|lg|[2-9]?xl)|(?:p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y)-\d+(?:\.5)?|rounded(?:-[a-z0-9]+)?|leading-(?:none|tight|snug|normal|relaxed|loose|\d+)|tracking-[a-z]+|font-(?:thin|light|normal|medium|semibold|bold))(?![\w-])/g;

test("sky components take type, space and radius from tokens, not Tailwind's scale", () => {
  const found = components
    .filter(({ file }) => file.startsWith("src/naptap/") && file.endsWith(".tsx") && file !== "src/naptap/account/button.tsx")
    .flatMap(({ file, source }) =>
      [...source.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap((m) =>
        [...(m[1] ?? m[2]).matchAll(TAILWIND_VALUE)].map((hit) => `${file}: ${hit[0]}`),
      ),
    );
  assert.deepEqual(found, []);
});

test("the Tailwind check sees a scale class and lets layout through", () => {
  const hits = (classes: string) => [...classes.matchAll(TAILWIND_VALUE)].map((m) => m[0]);
  assert.deepEqual(hits("naptap-x px-4 pt-3 text-sm -mx-4 rounded-lg font-semibold"), ["px-4", "pt-3", "text-sm", "-mx-4", "rounded-lg", "font-semibold"]);
  assert.deepEqual(hits("relative flex w-full max-w-[560px] text-center leading-none-x naptap-text-sm"), []);
});

test("the browser theme colour in layout.tsx is --naptap-theme-color", () => {
  const layout = read("src/app/layout.tsx").match(/themeColor:\s*"([^"]+)"/)?.[1];
  const token = read(TOKENS).match(/--naptap-theme-color:\s*([^;]+);/)?.[1];
  assert.ok(layout && token);
  assert.equal(layout.toLowerCase(), token.toLowerCase());
});

test("a closing page unmounts when its slide-out ends", async () => {
  const { SHEET_EXIT_MS } = await import("@/motion/timing.ts");
  const rule = stripComments(read("src/naptap/shell.css")).match(/\.naptap-sheet-out \{([^}]*)\}/)?.[1] ?? "";
  const token = rule.match(/animation-duration:\s*var\((--naptap-duration-\d+)\)/)?.[1];
  assert.ok(token, "the sheet-out rule reads a duration token");
  const value = read(TOKENS).match(new RegExp(`${token}:\\s*(\\d+)ms;`))?.[1];
  assert.equal(Number(value), SHEET_EXIT_MS);
});

const allCss = [TOKENS, ...SHEETS].map(read).map(stripComments).join("\n");
const defined = new Set([
  ...[...allCss.matchAll(/(--naptap-[\w-]+)\s*:/g)].map((m) => m[1]),
  // A component may set one on an element (style={{ "--naptap-rise-index": 2 }}).
  ...components.flatMap(({ source }) => [...source.matchAll(/["'](--naptap-[\w-]+)["']\s*:/g)].map((m) => m[1])),
]);
const read_ = (text: string) => [...text.matchAll(/var\((--naptap-[\w-]+)/g)].map((m) => m[1]);

test("every var(--naptap-*) a sheet or a component reads is defined", () => {
  const readNames = new Set([...read_(allCss), ...components.flatMap(({ source }) => read_(source))]);
  assert.deepEqual([...readNames].filter((name) => !defined.has(name)).sort(), []);
});

// --naptap-theme-color is read by layout.tsx's metadata, which the test above checks.
const READ_OUTSIDE_CSS = new Set(["--naptap-theme-color"]);

test("every token in tokens.css is read somewhere", () => {
  const tokenNames = [...stripComments(read(TOKENS)).matchAll(/(--naptap-[\w-]+)\s*:/g)]
    .map((m) => m[1])
    .filter((name) => !READ_OUTSIDE_CSS.has(name));
  const readNames = new Set([...read_(allCss), ...components.flatMap(({ source }) => read_(source))]);
  assert.deepEqual(tokenNames.filter((name) => !readNames.has(name)), []);
});
