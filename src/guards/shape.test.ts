import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { test } from "vitest";

// The shape AGENTS.md asks for under Taste, checked, so the code cannot drift back to one folder
// of 75 files with 1,000-line screens and names from a redesign nobody remembers (#143–#148).
// Each budget has an escape hatch: list the path with the reason, and the reviewer sees both.

const SOURCE = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" })
  .split("\n")
  .filter((path) => /\.(ts|tsx)$/.test(path) && !/\.test\.(ts|tsx)$/.test(path));

// A component file holds one screen, form or panel. Past this, a second thing has grown inside
// it: move it to its own file in the same folder.
const TSX_MAX_LINES = 400;
const LONG_ON_PURPOSE = new Map<string, string>();

// A folder says its role. Past this, it is turning into the flat folder #143 took apart: give the
// new files a subfolder named for what they are.
const FOLDER_MAX_FILES = 30;
const CROWDED_ON_PURPOSE = new Map<string, string>();

// Names #143 and #148 retired. "Sky" alone stays: it is the background that follows the hour.
const RETIRED_FILE = /^(inicio-|dia-|sky-(app|shell|form|drum|logger|nav)\b|sky-[\w-]*-(screen|dialog|switch)\b)|daybook/;
const RETIRED_FILE_ON_PURPOSE = new Map<string, string>([
  ["src/lib/daybook-redirects.ts", "it redirects the old /daybook URL, which stays for old links"],
]);
const RETIRED_NAME = /\b(Daybook[A-Z]\w*|useDaybook|Inicio[A-Z]\w*|Dia[A-Z]\w*Screen|Sky[A-Z]\w*(Screen|App|Shell|Form|Dialog|Switch))\b/;

test(`component files stay under ${TSX_MAX_LINES} lines`, () => {
  const long = SOURCE.filter((path) => path.endsWith(".tsx") && !LONG_ON_PURPOSE.has(path)).flatMap((path) => {
    const lines = readFileSync(path, "utf8").split("\n").length;
    return lines > TSX_MAX_LINES ? [`${path}: ${lines} lines`] : [];
  });
  assert.deepEqual(long, []);
});

test(`no folder holds more than ${FOLDER_MAX_FILES} source files`, () => {
  const counts = new Map<string, number>();
  for (const path of SOURCE) counts.set(dirname(path), (counts.get(dirname(path)) ?? 0) + 1);
  const crowded = [...counts]
    .filter(([folder, count]) => count > FOLDER_MAX_FILES && !CROWDED_ON_PURPOSE.has(folder))
    .map(([folder, count]) => `${folder}: ${count} files`);
  assert.deepEqual(crowded, []);
});

test("no file or identifier uses a retired name", () => {
  const files = SOURCE.filter((path) => RETIRED_FILE.test(basename(path)) && !RETIRED_FILE_ON_PURPOSE.has(path));
  const names = SOURCE.flatMap((path) =>
    readFileSync(path, "utf8")
      .split("\n")
      .flatMap((line, index) => {
        const found = line.match(RETIRED_NAME);
        return found ? [`${path}:${index + 1}: ${found[0]}`] : [];
      }),
  );
  assert.deepEqual([...files, ...names], []);
});
