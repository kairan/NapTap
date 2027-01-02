import { readFileSync } from "node:fs";
import path from "node:path";

// The app's stylesheets in cascade order: src/app/layout.tsx imports them in this order, and
// src/guards/stylesheets.test.ts keeps the two the same. Tests that read the CSS read it here,
// so a rule moved between files is still found. Tokens first (every value the others read),
// then the shell (the root, the skies, the nav),
// then widgets more than one screen uses, then one per screen, and contrast last, since it
// overrides them all.
export const STYLESHEETS = [
  "src/naptap/tokens.css",
  "src/naptap/shell.css",
  "src/naptap/ui/ui.css",
  "src/naptap/ui/sleep-kind.css",
  "src/naptap/ui/add-sheet.css",
  "src/naptap/ui/picker-sheet.css",
  "src/naptap/today/day-plan.css",
  "src/naptap/today/today.css",
  "src/naptap/day/day.css",
  "src/naptap/logger/logger.css",
  "src/naptap/event-type/event-type.css",
  "src/naptap/routine/routine.css",
  "src/naptap/account/account.css",
  "src/naptap/reminders/reminders.css",
  "src/naptap/contrast.css",
] as const;

/** Every stylesheet, concatenated in cascade order. For tests: it reads the files from disk. */
export function readStylesheets(): string {
  return STYLESHEETS.map((file) => readFileSync(path.join(process.cwd(), file), "utf8")).join("\n");
}

/**
 * The stylesheets with every token read through var() replaced by its value from tokens.css, so a
 * test can state a rule in the values a parent sees (`border-color: rgba(255, 255, 255, 0.72)`)
 * rather than in token names. A token whose value reads the environment (--naptap-safe) stays a
 * var(), as the rules that clear the home indicator name it.
 */
export function resolveTokens(css: string): string {
  const values = new Map(
    [...css.matchAll(/^\s*(--naptap-[\w-]+):\s*([^;]+);/gm)]
      .filter(([, , value]) => !value.includes("env("))
      .map(([, name, value]) => [name, value.trim()]),
  );
  let out = css;
  for (let previous = ""; previous !== out; ) {
    previous = out;
    out = out.replace(/var\((--naptap-[\w-]+)\)/g, (all, name: string) => values.get(name) ?? all);
  }
  return out;
}
