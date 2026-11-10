import { readFileSync } from "node:fs";
import path from "node:path";

// The app's stylesheets in cascade order: src/app/layout.tsx imports them in this order, and
// src/guards/stylesheets.test.ts keeps the two the same. Tests that read the CSS read it here,
// so a rule moved between files is still found. Shell first (the root, the skies, the nav),
// then widgets more than one screen uses, then one per screen, and contrast last, since it
// overrides them all.
export const STYLESHEETS = [
  "src/naptap/shell.css",
  "src/naptap/ui/ui.css",
  "src/naptap/today/today.css",
  "src/naptap/day/day.css",
  "src/naptap/logger/logger.css",
  "src/naptap/event-type/event-type.css",
  "src/naptap/routine/routine.css",
  "src/naptap/account/account.css",
  "src/naptap/contrast.css",
] as const;

/** Every stylesheet, concatenated in cascade order. For tests: it reads the files from disk. */
export function readStylesheets(): string {
  return STYLESHEETS.map((file) => readFileSync(path.join(process.cwd(), file), "utf8")).join("\n");
}
