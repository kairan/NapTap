import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "vitest";

// DESIGN.md is what an agent reads before building a screen, so a stale name in it sends the
// agent to a token or a file that is gone. tokens.css is the source of truth: the frontmatter's
// colours, radii and spaces must hold the same values, and every token or source path the prose
// names must exist.

const ROOT = process.cwd();
const doc = readFileSync(join(ROOT, "DESIGN.md"), "utf8");
const tokens = readFileSync(join(ROOT, "src/naptap/tokens.css"), "utf8");
const tokenValue = (name: string) => tokens.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, "m"))?.[1].trim();

/** `group: { key: value }` from the frontmatter's top-level maps of plain scalars. */
function frontmatterGroup(group: string): Map<string, string> {
  const front = doc.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  const block = front.match(new RegExp(`^${group}:\\n((?:  .*\\n?)*)`, "m"))?.[1] ?? "";
  return new Map(
    [...block.matchAll(/^  ([\w-]+):\s*"([^"]*)"$/gm)].map((m) => [m[1], m[2]]),
  );
}

for (const group of ["colors", "rounded", "spacing"]) {
  test(`DESIGN.md's ${group} match tokens.css`, () => {
    const entries = frontmatterGroup(group);
    assert.ok(entries.size > 0, `no ${group} in the frontmatter`);
    for (const [key, value] of entries) {
      assert.equal(tokenValue(`--naptap-${key}`)?.toLowerCase(), value.toLowerCase(), `${key} in DESIGN.md`);
    }
  });
}

test("every token DESIGN.md names is in tokens.css", () => {
  // `--naptap-white-a04` … `-a95` names a range by its ends; a bare suffix (`-day`) is a
  // shorthand for the family just named, so only full names are checked.
  const named = [...doc.matchAll(/--naptap-[a-z0-9_-]+/g)]
    .map((m) => m[0].replace(/-$/, ""))
    .filter((name) => !/(…|-)$/.test(name) && !name.endsWith("-sky-") && !/<|>/.test(name));
  // A family's stem (`--naptap-ring-*`, `--naptap-sky-<sky>-1…4`) passes when tokens of it exist.
  const missing = [...new Set(named)].filter(
    (name) => tokenValue(name) === undefined && !new RegExp(`^\\s*${name}-[\\w-]+:`, "m").test(tokens),
  );
  assert.deepEqual(missing, []);
});

function files(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files(path, out);
    else out.push(relative(ROOT, path));
  }
  return out;
}

test("every source path DESIGN.md names exists", () => {
  // The prose names a file by its full path, or after it by the part that tells it apart
  // (`today/quick-orbs.tsx`, `springs.ts`): a path passes when a file under src ends with it.
  const all = files(join(ROOT, "src"));
  const paths = [...doc.matchAll(/`((?:src\/)?[\w/.-]+\.(?:tsx?|css))`/g)].map((m) => m[1]);
  const missing = [...new Set(paths)].filter((path) => !all.some((file) => file === path || file.endsWith(`/${path}`)));
  assert.deepEqual(missing, []);
});

test("every source path a /design card names exists", async () => {
  const { CATALOG } = await import("@/naptap/design/catalog.ts");
  const missing = CATALOG.flatMap((entry) => entry.source.map((path) => ({ id: entry.id, path }))).filter(
    ({ path }) => !existsSync(join(ROOT, path)),
  );
  assert.deepEqual(missing, []);
});

test("every naptap-* class DESIGN.md and the /design cards name is used in the code", async () => {
  const { CATALOG } = await import("@/naptap/design/catalog.ts");
  const prose = [doc, ...CATALOG.map((entry) => `${entry.when} ${entry.dont}`)].join("\n");
  // `.naptap-x` is the placeholder in "name the element: button.naptap-x"; a stem written with
  // a placeholder (`.naptap-color-<name>`, `.naptap-kind-*`) passes when some class carries it.
  // A class is named with its dot (`.naptap-glass`) or bare (`naptap-color-*`); a token's `--`
  // keeps it out, as the token test above covers those.
  const named = [...new Set([...prose.matchAll(/(?<![\w-])\.?(naptap-[a-z0-9-]+)/g)].map((m) => m[1]))].filter((name) => name !== "naptap-x");
  const code = files(join(ROOT, "src"))
    .filter((file) => /\.(tsx?|css)$/.test(file) && !file.startsWith("src/guards/") && !file.startsWith("src/naptap/design/catalog"))
    .map((file) => readFileSync(join(ROOT, file), "utf8"))
    .join("\n");
  const missing = named.filter((name) =>
    name.endsWith("-") ? !code.includes(name) : !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code),
  );
  assert.deepEqual(missing, []);
});

// The craft skills (.agents/skills/craft) treat a DESIGN.md with no Product section as a missing
// brief and send the agent to craft-setup, which would rewrite this file in its own template. So
// the section stays, and craft-setup is not installed at all: the rule is the missing skill.
test("DESIGN.md keeps the Product section the craft skills look for", () => {
  assert.match(doc, /^## Product$/m);
});

test("craft-setup is not installed, and every linked skill exists", () => {
  if (existsSync(join(ROOT, "skills-lock.json"))) {
    const lock = JSON.parse(readFileSync(join(ROOT, "skills-lock.json"), "utf8")) as { skills: Record<string, unknown> };
    assert.ok(!("craft-setup" in lock.skills), "skills-lock.json lists craft-setup: `npx skills update` would bring it back");
  }
  for (const dir of [".agents/skills", ".claude/skills"]) {
    if (!existsSync(join(ROOT, dir))) continue;
    const names = readdirSync(join(ROOT, dir));
    assert.ok(!names.includes("craft-setup"), `${dir}/craft-setup would rewrite DESIGN.md in craft's template`);
    for (const name of names) assert.ok(existsSync(join(ROOT, dir, name, "SKILL.md")), `${dir}/${name} has no SKILL.md`);
  }
});
