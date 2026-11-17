import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { STYLESHEETS, readStylesheets } from "@/naptap/stylesheets.ts";

// The cascade is the order layout.tsx imports the stylesheets in. Tests read them through
// STYLESHEETS, so a sheet the layout loads but the list leaves out, or loads in another order,
// would let a test pass on CSS the app does not have.
function layoutSheets(source: string): string[] {
  return [...source.matchAll(/^import "@\/(naptap\/[^"]+\.css)";$/gm)].map(([, file]) => `src/${file}`);
}

test("layout.tsx imports exactly the stylesheets STYLESHEETS lists, in the same order", () => {
  const layout = readFileSync(join(process.cwd(), "src/app/layout.tsx"), "utf8");
  assert.deepEqual(layoutSheets(layout), [...STYLESHEETS]);
  for (const file of STYLESHEETS) assert.ok(existsSync(join(process.cwd(), file)), file);
});

test("the order check sees a sheet out of place", () => {
  const swapped = 'import "@/naptap/ui/ui.css";\nimport "@/naptap/shell.css";\n';
  assert.deepEqual(layoutSheets(swapped), ["src/naptap/ui/ui.css", "src/naptap/shell.css"]);
  assert.notDeepEqual(layoutSheets(swapped), STYLESHEETS.slice(0, 2));
});

// ADR 0011: one prefix. A class is naptap-*, or paints the sky itself (the root, the four skies,
// its stars, sun and arc, and the sky picker on Conta), or is a state (is-*, from-edge, to-edge)
// or a motion piece from src/motion (log-*). After naptap- comes a word, not a two-letter code.
const SKY_CLASS = /^sky(-(dawn|day|dusk|night|stars|sun)|-arc(-[a-z]+)*|-theme(-[a-z]+)*)?$/;
const OTHER_CLASS = /^(naptap|is-[a-z-]+|from-edge|to-edge|log-[a-z-]+)$/;

function stylesheetClasses(css: string): string[] {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{[^{}]*\}/g, "{}");
  return [...new Set([...code.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(([, name]) => name))];
}

function badClasses(classes: string[]): string[] {
  return classes.filter((name) => {
    if (name.startsWith("naptap-")) return name.slice("naptap-".length).split("-")[0].length < 3;
    return !SKY_CLASS.test(name) && !OTHER_CLASS.test(name);
  });
}

// The /design board's sheet is imported by its page alone, so it is not in STYLESHEETS; its
// classes follow the same rule (naptap-design-*, or the app's own).
const DESIGN_SHEET = "src/naptap/design/design.css";

test("every class is naptap-* with a word after it, or one of the sky's own (ADR 0011)", () => {
  const css = `${readStylesheets()}\n${readFileSync(join(process.cwd(), DESIGN_SHEET), "utf8")}`;
  assert.deepEqual(badClasses(stylesheetClasses(css)), []);
});

test("the class check refuses the old prefix and the short codes", () => {
  assert.deepEqual(
    badClasses(stylesheetClasses(".sky-ed-save { color: red } .naptap-wk .naptap-c-blue {} /* .sky-q */ .sky-glass {}")),
    ["sky-ed-save", "naptap-wk", "naptap-c-blue", "sky-glass"],
  );
  assert.deepEqual(badClasses(stylesheetClasses(".sky.sky-dawn .naptap-edit-save.is-on, .sky-arc-track {}")), []);
});

// The same rule for the markup's own classes (Tailwind's utilities are not ours to name): a class
// no sheet styles still names a part, and one left in the old prefix is what the next reader
// copies. Only the fixed words of a className are read; a class built at run time
// (`naptap-color-${colour}`) is left to the sheets.
const MARKUP = (readdirSync("src", { recursive: true }) as string[])
  .map((path) => join("src", path).split("\\").join("/"))
  .filter((path) => path.endsWith(".tsx") && !path.endsWith(".test.tsx"));

function markupClasses(source: string): string[] {
  const values = [...source.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].map(([, plain, template]) =>
    (plain ?? template).replace(/\$\{[^}]*\}/g, "${}"),
  );
  return [...new Set(values.flatMap((value) => value.split(/\s+/)).filter((name) => /^(sky|naptap)(-|$)/.test(name) && !name.includes("${}")))];
}

test("every class the markup writes follows the same rule (ADR 0011)", () => {
  const bad = MARKUP.flatMap((path) => badClasses(markupClasses(readFileSync(path, "utf8"))).map((name) => `${path}: ${name}`));
  assert.deepEqual(bad, []);
});

test("the markup check reads plain and template classNames, and skips the parts built at run time", () => {
  const source = '<span className="sky-ed-shown" /><div className={`naptap-row ${on ? "is-on" : ""} naptap-color-${c} sky-q flex px-4`} />';
  assert.deepEqual(markupClasses(source), ["sky-ed-shown", "naptap-row", "sky-q"]);
  assert.deepEqual(badClasses(markupClasses(source)), ["sky-ed-shown", "sky-q"]);
});

// Place with the drawn box (AGENTS.md): Dia stacks blocks by `top` and `height`, so padding and a
// border must sit inside that height. Tailwind's preflight, loaded first, makes every box
// border-box; this holds while it is loaded and no stylesheet turns a box back to content-box.
test("every box is border-box: the preflight is loaded and nothing sets content-box (R11)", () => {
  const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(globals, /^@import "tailwindcss";$/m);
  const css = `${readStylesheets()}\n${globals}\n${readFileSync(join(process.cwd(), DESIGN_SHEET), "utf8")}`;
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /box-sizing:\s*content-box/);
});
