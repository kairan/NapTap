#!/usr/bin/env node
// A checked rule can fail (AGENTS.md): an invariant that names a guard must break when that guard
// is removed. Each spec in docs/statecharts/<name>/ lists its guards in mutations.txt. For each one
// this script checks that the invariant holds on the spec as written, then removes the guard in a
// copy and expects TLC to report that invariant violated. Run: pnpm run tlc:mutate
// It needs Java 11+ and tla2tools.jar (TLA2TOOLS_JAR, or tla2tools.jar on PATH or in the cwd).
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

function findJar() {
  const candidates = [
    process.env.TLA2TOOLS_JAR,
    join(process.cwd(), "tla2tools.jar"),
    ...(process.env.PATH ?? "").split(delimiter).map((dir) => join(dir, "tla2tools.jar")),
  ];
  const jar = candidates.find((path) => path && existsSync(path));
  if (!jar) {
    console.error("tla2tools.jar not found: set TLA2TOOLS_JAR (https://github.com/tlaplus/tlaplus/releases).");
    process.exit(2);
  }
  return jar;
}

// mutations.txt: blocks separated by a blank line. `#` lines are comments; `invariant X` names
// what must break; `find` lines (joined by newlines) are text that occurs once in the spec, and
// `replace` lines are what takes its place (none removes it).
function parseMutations(text) {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").filter((line) => line.trim() && !line.startsWith("#")))
    .filter((lines) => lines.length > 0)
    .map((lines) => {
      const field = (name) => lines.filter((line) => line.startsWith(`${name} `) || line === name).map((line) => line.slice(name.length + 1));
      const [invariant] = field("invariant");
      if (!invariant) throw new Error(`a mutation block names no invariant:\n${lines.join("\n")}`);
      return { invariant, find: field("find").join("\n"), replace: field("replace").join("\n") };
    });
}

function runTlc(jar, dir, spec, cfgText) {
  writeFileSync(join(dir, "Mutate.cfg"), cfgText);
  const run = spawnSync("java", ["-XX:+UseParallelGC", "-cp", jar, "tlc2.TLC", "-workers", "auto", "-config", "Mutate.cfg", spec], {
    cwd: dir,
    encoding: "utf8",
  });
  return `${run.stdout}\n${run.stderr}`;
}

function configFor(original, invariant) {
  const kept = original.split("\n").filter((line) => !/^\s*INVARIANTS?\b/.test(line));
  return `${kept.join("\n")}\nINVARIANT ${invariant}\n`;
}

const jar = findJar();
try {
  execFileSync("java", ["-version"], { stdio: "ignore" });
} catch {
  console.error("java did not run: TLC needs a Java 11+ runtime on PATH.");
  process.exit(2);
}
const root = resolve("docs/statecharts");
const only = process.argv.slice(2);
let failed = 0;

for (const name of readdirSync(root)) {
  const dir = join(root, name);
  if (!existsSync(join(dir, "mutations.txt"))) continue;
  if (only.length && !only.includes(name)) continue;
  const spec = readdirSync(dir).find((file) => file.endsWith(".tla"));
  const cfg = readFileSync(join(dir, spec.replace(/\.tla$/, ".cfg")), "utf8");
  const source = readFileSync(join(dir, spec), "utf8");
  for (const mutation of parseMutations(readFileSync(join(dir, "mutations.txt"), "utf8"))) {
    const label = `${name}: ${mutation.invariant}`;
    const occurrences = source.split(mutation.find).length - 1;
    if (occurrences !== 1) {
      console.error(`✗ ${label}: the guard text occurs ${occurrences} times in ${spec}, not once`);
      failed += 1;
      continue;
    }
    const work = mkdtempSync(join(tmpdir(), "tlc-mutate-"));
    try {
      cpSync(dir, work, { recursive: true });
      const violated = `Invariant ${mutation.invariant} is violated`;
      if (runTlc(jar, work, spec, configFor(cfg, mutation.invariant)).includes(violated)) {
        console.error(`✗ ${label}: fails on the spec as written, so removing the guard proves nothing`);
        failed += 1;
        continue;
      }
      writeFileSync(join(work, spec), source.replace(mutation.find, mutation.replace));
      if (runTlc(jar, work, spec, configFor(cfg, mutation.invariant)).includes(violated)) {
        console.log(`✓ ${label}: holds, and breaks without its guard`);
      } else {
        console.error(`✗ ${label}: still holds with its guard removed`);
        failed += 1;
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}

process.exit(failed ? 1 : 0);
