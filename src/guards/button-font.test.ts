import assert from "node:assert/strict";
import { readStylesheets } from "@/naptap/stylesheets.ts";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";

// `.sky button { font: inherit; color: inherit; letter-spacing: inherit }` has specificity
// (0,1,1). A rule that styles a button through a bare class (`.naptap-x`, (0,1,0)) loses to it for
// font (and line-height, which the shorthand sets), colour and letter-spacing, so the button
// silently gets the inherited look (#81). The fix is to name the element (`button.naptap-x`).
// A `font` shorthand on a button class (`button.naptap-x { font: inherit }`, `{ font: 400 1rem serif }`)
// resets the font longhands another class on the same button set at the same specificity
// (#116: it cleared `tabular-nums`), so button classes use longhands only.
//
// Limits, kept pragmatic: classes come from the opening tag of each `<button` in src/**/*.tsx
// (string literals, template literals and string literals of local identifiers used in className;
// `${...}` pieces are dropped and a trailing-dash fragment such as `naptap-kind-` matches by prefix).
// Classes a component receives as a prop (`<LogButton className=...>`) are read from the
// `className="..."` of any JSX tag that names LogButton. A class built any other way is not seen.
// CSS: comments, @media/@supports/@layer nesting, selector lists, :is/:not/:where/:has are read;
// native CSS nesting, `!important`, and rules outside `.sky` are not modelled. A bare rule on a
// class shared with non-buttons passes when a `button.naptap-x` rule sets the same property.

type Spec = [number, number, number];
const BUTTON_RULE: Spec = [0, 1, 1];
const WATCHED = /^(font($|-)|line-height$|color$|letter-spacing$)/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith(".tsx") && !path.endsWith(".test.tsx")) out.push(path);
  }
  return out;
}

function stringLiterals(expression: string): string[] {
  const found: string[] = [];
  for (const m of expression.matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`/g)) {
    const text = m[1] ?? m[2] ?? m[3];
    found.push(text.replace(/\$\{[^}]*\}/g, " "));
    if (m[3] !== undefined) for (const inner of text.matchAll(/\$\{([^}]*)\}/g)) found.push(...stringLiterals(inner[1]));
  }
  return found;
}

// The text of a tag from `start` to its closing `>`, skipping `>` inside braces and strings.
function openingTag(source: string, start: number): string {
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    const c = source[i];
    if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    else if (c === ">" && depth === 0 && source[i - 1] !== "=") return source.slice(start, i);
  }
  return source.slice(start);
}

export function buttonClassTokens(source: string): Set<string> {
  const tokens = new Set<string>();
  const add = (literal: string) => literal.split(/\s+/).filter(Boolean).forEach((c) => tokens.add(c));
  for (const open of source.matchAll(/<(button|LogButton)\b/g)) {
    const tag = openingTag(source, open.index!);
    const attr = tag.match(/\bclassName=("[^"]*"|\{)/);
    if (!attr) continue;
    let expression = attr[1];
    if (expression === "{") {
      const from = attr.index! + attr[0].length - 1;
      let depth = 0;
      let end = from;
      for (; end < tag.length; end += 1) {
        if (tag[end] === "{") depth += 1;
        if (tag[end] === "}" && --depth === 0) break;
      }
      expression = tag.slice(from, end + 1);
    }
    stringLiterals(expression).forEach(add);
    for (const id of expression.matchAll(/\b([a-z]\w*)\b/gi)) {
      for (const def of source.matchAll(new RegExp(`\\b${id[1]}\\s*[=:][^;\\n]*`, "g"))) {
        stringLiterals(def[0]).forEach(add);
      }
    }
  }
  return tokens;
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

type Rule = { selector: string; declarations: Map<string, string> };

function parseDeclarations(body: string): Map<string, string> {
  const map = new Map<string, string>();
  let depth = 0;
  let current = "";
  const flush = () => {
    const i = current.indexOf(":");
    if (i > 0) map.set(current.slice(0, i).trim().toLowerCase(), current.slice(i + 1).trim());
    current = "";
  };
  for (const c of body) {
    if (c === "(") depth += 1;
    if (c === ")") depth -= 1;
    if (c === ";" && depth === 0) flush();
    else current += c;
  }
  flush();
  return map;
}

export function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const text = stripComments(css);
  const parse = (from: number, to: number) => {
    let i = from;
    while (i < to) {
      const open = text.indexOf("{", i);
      if (open === -1 || open >= to) return;
      let depth = 1;
      let close = open + 1;
      for (; close < to && depth > 0; close += 1) {
        if (text[close] === "{") depth += 1;
        if (text[close] === "}") depth -= 1;
      }
      const prelude = text.slice(i, open).trim();
      const inner = [open + 1, close - 1] as const;
      if (prelude.startsWith("@")) {
        if (/^@(media|supports|layer|container)/.test(prelude)) parse(...inner);
      } else {
        const declarations = parseDeclarations(text.slice(...inner));
        for (const selector of splitTop(prelude, ",")) rules.push({ selector, declarations });
      }
      i = close;
    }
  };
  parse(0, text.length);
  return rules;
}

function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const c of text) {
    if (c === "(" || c === "[") depth += 1;
    if (c === ")" || c === "]") depth -= 1;
    if (c === separator && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += c;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function add(a: Spec, b: Spec): Spec {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function specificity(selector: string): Spec {
  let total: Spec = [0, 0, 0];
  const re = /::?[\w-]+(\((?:[^()]|\([^()]*\))*\))?|#[\w-]+|\.[\w-]+|\[[^\]]*\]|[a-z][\w-]*|\*/gi;
  for (const m of selector.matchAll(re)) {
    const token = m[0];
    if (token.startsWith("::")) total = add(total, [0, 0, 1]);
    else if (token.startsWith(":")) {
      const name = token.match(/^:([\w-]+)/)![1].toLowerCase();
      if (name === "where") continue;
      if (["is", "not", "has", "matches"].includes(name)) {
        const args = splitTop(m[1]!.slice(1, -1), ",").map(specificity);
        const max = args.reduce<Spec>((x, y) => (compare(y, x) > 0 ? y : x), [0, 0, 0]);
        total = add(total, max);
      } else total = add(total, [0, 1, 0]);
    } else if (token.startsWith("#")) total = add(total, [1, 0, 0]);
    else if (token.startsWith(".") || token.startsWith("[")) total = add(total, [0, 1, 0]);
    else if (token !== "*") total = add(total, [0, 0, 1]);
  }
  return total;
}

function compare(a: Spec, b: Spec): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// The last compound selector is the element the rule styles.
function subject(selector: string): string {
  const compounds = selector.split(/\s*[>+~]\s*|\s+(?![^(]*\))/);
  return compounds[compounds.length - 1] ?? selector;
}

export function losingRules(css: string, buttonClasses: Set<string>): string[] {
  const exact = new Set([...buttonClasses].filter((c) => !c.endsWith("-")));
  const prefixes = [...buttonClasses].filter((c) => c.endsWith("-"));
  const isButtonClass = (name: string) => exact.has(name) || prefixes.some((p) => name.startsWith(p));
  const rules = parseRules(css).map((rule) => {
    // Classes outside :not()/:is() lists, with pseudo-class arguments removed.
    const own = subject(rule.selector).replace(/:[\w-]+\((?:[^()]|\([^()]*\))*\)/g, "");
    const named = /(^|[^\w-])button(?![\w-])/.test(own.replace(/\[[^\]]*\]/g, ""));
    const classes = [...own.matchAll(/\.([\w-]+)/g)].map((m) => m[1]).filter(isButtonClass);
    return { ...rule, named, classes };
  });
  // A class shared with other elements keeps its bare rule for them when a rule that names the
  // button sets the same property: `.sky-x { font-size }` plus `button.sky-x { font-size }`.
  const covered = new Set<string>();
  for (const rule of rules) {
    if (!rule.named || compare(specificity(rule.selector), BUTTON_RULE) < 0) continue;
    for (const cls of rule.classes) for (const property of rule.declarations.keys()) covered.add(`${cls} ${property}`);
  }
  const problems: string[] = [];
  for (const { selector, declarations, named, classes } of rules) {
    // A shorthand that wins resets every font longhand another class on the button set (#116).
    const wins = named || compare(specificity(selector), BUTTON_RULE) >= 0;
    if (classes.length > 0 && wins && declarations.has("font")) problems.push(`${selector} { font }`);
    if (named || classes.length === 0 || compare(specificity(selector), BUTTON_RULE) >= 0) continue;
    for (const [property, value] of declarations) {
      if (!WATCHED.test(property) || /!important/.test(value)) continue;
      if (classes.every((cls) => covered.has(`${cls} ${property}`))) continue;
      problems.push(`${selector} { ${property} }`);
    }
  }
  return problems;
}

test("the checker flags a bare-class font rule and accepts one that names the button", () => {
  const classes = new Set(["sky-x", "sky-k-"]);
  assert.deepEqual(losingRules(".sky-x { font-size: 12px; color: red; margin: 0 }", classes), [
    ".sky-x { font-size }",
    ".sky-x { color }",
  ]);
  // A class shared with a span keeps its bare rule once the button has its own.
  assert.deepEqual(losingRules(".sky-x { color: red } button.sky-x { color: red }", classes), []);
  assert.deepEqual(losingRules(".sky-x { color: red } button.sky-x { margin: 0 }", classes), [".sky-x { color }"]);
  assert.deepEqual(losingRules("@media (hover: hover) { .sky-k-a, .sky-y { letter-spacing: 1px } }", classes), [
    ".sky-k-a { letter-spacing }",
  ]);
  assert.deepEqual(losingRules(".sky button.sky-x { font-weight: 600 } button.sky-x { color: red }", classes), []);
  assert.deepEqual(losingRules(".sky-x { line-height: 1.1 }", classes), [".sky-x { line-height }"]);
  for (const value of ["inherit", "unset", "inherit !important", "400 1rem serif"]) {
    assert.deepEqual(losingRules(`button.sky-x { font: ${value} }`, classes), ["button.sky-x { font }"]);
  }
  assert.deepEqual(losingRules(".sky-x { font: inherit }", classes), [".sky-x { font }"]);
  assert.deepEqual(losingRules(".sky .sky-x, .sky-x:hover { font-size: 1px } .sky-x { margin: 0 }", classes), []);
  assert.deepEqual(losingRules("/* .sky-x { color: red } */ .sky-y { color: red }", classes), []);
  assert.deepEqual(specificity(".sky :is(a, .b.c):not(.d)"), [0, 4, 0]);
  assert.deepEqual(buttonClassTokens('<button type="button" className={`sky-a ${x ? "sky-b" : ""} sky-k-${k}`}>'), new Set(["sky-a", "sky-b", "sky-k-"]));
});

test("no class on a <button> sets font, line-height, colour or letter-spacing below .sky button", () => {
  const classes = new Set<string>();
  for (const file of walk(join(process.cwd(), "src"))) {
    buttonClassTokens(readFileSync(file, "utf8")).forEach((c) => classes.add(c));
  }
  assert.ok(classes.has("naptap-button") && classes.has("naptap-fab"), "button classes were not found");
  const css = readStylesheets();
  assert.deepEqual(
    losingRules(css, classes),
    [],
    "these lose to `.sky button`; write `.sky button.naptap-x` (name the element)",
  );
});
