import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "vitest";

// The shape AGENTS.md asks for under Taste, checked, so the code cannot drift back to one folder
// of 75 files with 1,000-line screens and names from a redesign nobody remembers (#143–#148).
// Each budget has an escape hatch: list the path with the reason, and the reviewer sees both.

// The files on disk, not `git ls-files`: the pre-push hook checks a commit in a temporary
// worktree with the pusher's GIT_DIR still set, and git would list the other checkout.
const SOURCE = (readdirSync("src", { recursive: true }) as string[])
  .map((path) => join("src", path).split("\\").join("/"))
  .filter((path) => /\.(ts|tsx)$/.test(path) && !/\.test\.(ts|tsx)$/.test(path));

// A component file holds one screen, form or panel, and a hook (`use-*.ts`) one job. Past this, a
// second thing has grown inside it: move it to its own file in the same folder.
const TSX_MAX_LINES = 400;
const LONG_ON_PURPOSE = new Map<string, string>();
const budgeted = (path: string) => path.endsWith(".tsx") || /(^|\/)use-[\w-]+\.ts$/.test(path);

// A stylesheet belongs to one screen folder (ADR 0011). Past this, it is turning back into the
// sheet for every screen that ADR split.
const CSS_MAX_LINES = 1000;
const CSS = (readdirSync("src", { recursive: true }) as string[])
  .map((path) => join("src", path).split("\\").join("/"))
  .filter((path) => path.endsWith(".css"));
const LONG_CSS_ON_PURPOSE = new Map<string, string>([
  [
    "src/naptap/day/day.css",
    "the journal track (blocks, pills, marks and their tap areas) is most of Dia; its rules lean on one another's order",
  ],
]);

// A folder says its role. Past this, it is turning into the flat folder #143 took apart: give the
// new files a subfolder named for what they are.
const FOLDER_MAX_FILES = 30;
const CROWDED_ON_PURPOSE = new Map<string, string>();

// Names #143 and #148 retired, in file and folder names and in code, and the forms the server
// move left behind (the store was BackupStore, the tabs "inicio" and "dia", the copy keys under
// sky.*, emptiedLog an alias of clearLog). "Sky" alone stays: it is the
// background that follows the hour (SkyTheme, sky-arc.tsx, and the few CSS classes that paint it, ADR 0011).
const RETIRED_PATH_PART =
  /^(inicio-|dia-)|^sky-(app|shell|form|drum|logger|nav|[\w-]+-(screen|dialog|switch))(\.|$)|daybook/;
const RETIRED_PATH_ON_PURPOSE = new Map<string, string>();
const RETIRED_NAME = new RegExp(
  "\\b(" +
    [
      "SkyApp", "SkyShell", "InicioScreen", "DiaScreen", "DiaView", "SkyTimelineScreen", "SkyEditScreen",
      "SkyNewScreen", "SkyEventTypeScreen", "SkyDiaSwitch", "SkyBabyDialog", "SkyBabyForm",
      "Daybook[A-Z]\\w*", "useDaybook\\w*", "Inicio[A-Z]\\w*", "Sky\\w*(Screen|Shell|Dialog|Switch)",
      "BackupStore", "emptiedLog", '(?<=")(inicio|dia)(?=")', "sky\\.newType", "sky\\.medicine\\.amount",
    ].join("|") +
    ")(Props)?\\b",
);
// A comment may name the old names: it is how a reader learns why a key kept one.
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*|\{\/\*)/;

function lineCount(text: string): number {
  const lines = text.split("\n").length;
  return text.endsWith("\n") ? lines - 1 : lines;
}

function retiredPath(path: string): boolean {
  return !RETIRED_PATH_ON_PURPOSE.has(path) && path.split("/").some((part) => RETIRED_PATH_PART.test(part));
}

function retiredNames(path: string, text: string): string[] {
  return text.split("\n").flatMap((line, index) => {
    if (COMMENT_LINE.test(line)) return [];
    const found = line.match(RETIRED_NAME);
    return found ? [`${path}:${index + 1}: ${found[0]}`] : [];
  });
}

function overBudget(paths: string[], max: number): string[] {
  return paths.flatMap((path) => {
    const lines = lineCount(readFileSync(path, "utf8"));
    return lines > max ? [`${path}: ${lines} lines`] : [];
  });
}

test(`component files and hooks stay under ${TSX_MAX_LINES} lines`, () => {
  assert.deepEqual(overBudget(SOURCE.filter((path) => budgeted(path) && !LONG_ON_PURPOSE.has(path)), TSX_MAX_LINES), []);
});

test(`stylesheets stay under ${CSS_MAX_LINES} lines`, () => {
  assert.ok(CSS.length > 0, "found no stylesheet");
  assert.deepEqual(overBudget(CSS.filter((path) => !LONG_CSS_ON_PURPOSE.has(path)), CSS_MAX_LINES), []);
  for (const path of LONG_CSS_ON_PURPOSE.keys()) assert.ok(CSS.includes(path), `${path} is listed but gone`);
});

test(`no folder holds more than ${FOLDER_MAX_FILES} source files`, () => {
  const counts = new Map<string, number>();
  for (const path of SOURCE) counts.set(dirname(path), (counts.get(dirname(path)) ?? 0) + 1);
  const crowded = [...counts]
    .filter(([folder, count]) => count > FOLDER_MAX_FILES && !CROWDED_ON_PURPOSE.has(folder))
    .map(([folder, count]) => `${folder}: ${count} files`);
  assert.deepEqual(crowded, []);
});

test("no file, folder or identifier uses a retired name", () => {
  const paths = SOURCE.filter(retiredPath);
  const names = SOURCE.flatMap((path) => retiredNames(path, readFileSync(path, "utf8")));
  assert.deepEqual([...paths, ...names], []);
});

// The app's old name is spelled in one place: the file that moves what an earlier version saved.
const OLD_APP_NAME_ON_PURPOSE = new Map<string, string>([
  ["src/naptap/storage/legacy-keys.ts", "it moves the keys an earlier version saved under the old name"],
]);

test("the old app name is written only where saved keys are moved", () => {
  const found = SOURCE.filter((path) => !OLD_APP_NAME_ON_PURPOSE.has(path)).flatMap((path) =>
    readFileSync(path, "utf8")
      .split("\n")
      .flatMap((line, index) => (/daybook/i.test(line) ? [`${path}:${index + 1}`] : [])),
  );
  assert.deepEqual(found, []);
});

test("the retired-name checks catch the old names and pass the live ones (#150)", () => {
  for (const path of ["src/naptap/logger/sky-edit-screen.tsx", "src/daybook/shell.tsx", "src/lib/daybook-redirects.ts", "src/naptap/sky-app.tsx", "src/naptap/inicio-screen.tsx"]) {
    assert.ok(retiredPath(path), path);
  }
  for (const path of ["src/naptap/today/sky-arc.tsx", "src/naptap/ui/sky-form-link.tsx", "src/naptap/ui/sky-drum-body.tsx", "src/app/sky-redirects.ts", "src/naptap/day/dial.tsx"]) {
    assert.ok(!retiredPath(path), path);
  }
  for (const code of ["export function SkyShell() {}", "export function SkyApp() {}", "export function DiaScreen() {}", "type DiaScreenProps = {};", "const x = useDaybook();", "type T = DaybookState;", "export function SkyFooScreen() {}", "let s: BackupStore;", "export const emptiedLog = clearLog;", 'type Tab = "inicio" | "today";', 'changeTab("dia");', 't(locale, "sky.newType")', 't(locale, "sky.medicine.amount")']) {
    assert.equal(retiredNames("x.tsx", code).length, 1, code);
  }
  for (const code of ["type T = SkyTheme;", "skyAppearance(now);", "<SkyArc />", "<Dialog />", "<DiaperPanel />", "// The app was called Daybook; useDaybook read this key.", " * DaybookProvider was the old name.", "        {/* SkyBabyDialog kept this close control. */}", 'type Tab = "today" | "day";', 'const s: ServerStore = getStore();', 't(locale, "sky.theme.dawn")', 'const x = "dial";']) {
    assert.deepEqual(retiredNames("x.tsx", code), [], code);
  }
  for (const path of ["src/naptap/day/day-screen.tsx", "src/backup/use-cloud-copy.ts", "src/naptap/ui/use-modal-focus.ts", "use-x.ts"]) {
    assert.ok(budgeted(path), path);
  }
  for (const path of ["src/backup/answers.ts", "src/naptap/domain/user-settings.ts", "src/naptap/reuse-x.ts"]) {
    assert.ok(!budgeted(path), path);
  }
  assert.equal(lineCount("a\n".repeat(400)), 400);
  assert.equal(lineCount("a\n".repeat(400) + "a"), 401);
});
