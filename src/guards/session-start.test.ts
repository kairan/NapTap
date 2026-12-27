import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, test } from "vitest";

// scripts/claude-session-start.sh tells the agent when its checkout is behind origin/main. It runs
// at the start of every session, so it must stay silent when there is nothing to say and must
// never fail or change the checkout.

const script = resolve("scripts/claude-session-start.sh");
let dir: string;

// The pre-push hook runs this suite with GIT_DIR set, which would point these commands at the real repo.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
) as NodeJS.ProcessEnv;

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, env, encoding: "utf8" });
const commit = (cwd: string, message: string) =>
  git(cwd, "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", message);
const start = (cwd: string) => {
  // Run as settings.json runs it: the file itself, from wherever the session's shell is.
  const run = spawnSync(script, [], { cwd: tmpdir(), env: { ...env, CLAUDE_PROJECT_DIR: cwd }, encoding: "utf8" });
  assert.equal(run.status, 0, String(run.error ?? run.stderr));
  return run.stdout;
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "naptap-session-start-"));
  git(dir, "init", "-q", "-b", "main", "origin");
  commit(join(dir, "origin"), "one");
  git(dir, "clone", "-q", "origin", "clone");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("an up-to-date checkout says nothing", () => {
  assert.equal(start(join(dir, "clone")), "");
});

test("a checkout behind origin/main says by how much, and is left where it was", () => {
  const clone = join(dir, "clone");
  const before = git(clone, "rev-parse", "HEAD");
  commit(join(dir, "origin"), "two");
  commit(join(dir, "origin"), "three");
  assert.match(start(clone), /\(main\) is 2 commit\(s\) behind origin\/main/);
  git(clone, "checkout", "-q", "--detach");
  assert.match(start(clone), /\(a detached HEAD\) is 2 commit/);
  assert.equal(git(clone, "rev-parse", "HEAD"), before);
});

test("a single-branch clone of another branch still sees main move", () => {
  const origin = join(dir, "origin");
  git(origin, "branch", "feature");
  git(dir, "clone", "-q", "--single-branch", "-b", "feature", "origin", "single");
  commit(origin, "two");
  assert.match(start(join(dir, "single")), /\(feature\) is 1 commit/);
});

test("the ssh command set in git config is kept", () => {
  const clone = join(dir, "clone");
  const log = join(dir, "ssh.log");
  git(clone, "config", "core.sshCommand", `echo custom >> '${log}'; false`);
  git(clone, "remote", "set-url", "origin", "ssh://git@example.invalid/x.git");
  assert.match(start(clone), /Could not fetch/);
  assert.match(readFileSync(log, "utf8"), /custom/);
});

test("a fetch that fails is said, and a repo with no origin is left alone", () => {
  const clone = join(dir, "clone");
  git(clone, "remote", "set-url", "origin", join(dir, "gone"));
  assert.match(start(clone), /Could not fetch origin\/main/);
  git(clone, "remote", "remove", "origin");
  assert.equal(start(clone), "");
});

test("settings.json runs it when a session starts, with a time limit", () => {
  const settings = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
  const hooks = (settings.hooks.SessionStart as { hooks: { command: string; timeout?: number }[] }[]).flatMap((h) => h.hooks);
  const hook = hooks.find((h) => h.command.includes("scripts/claude-session-start.sh"));
  assert.ok(hook?.timeout && hook.timeout <= 30);
});
