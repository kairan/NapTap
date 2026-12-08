import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { refusal } from "../../scripts/claude-tool-gate.mjs";

// The PreToolUse hook holds three gates that used to be lines in AGENTS.md: no --no-verify, merge
// only through scripts/merge-pr.sh, and vitest only inside the memory cap.

const bash = (command: string, capped = true) => refusal("Bash", { command }, capped) as string | null;

test("skipping the git hooks is refused, however it is spelled", () => {
  for (const command of [
    "git push --no-verify",
    "git push -u origin feat --no-verify",
    "git commit -m wip --no-verify",
    "git commit -nm wip",
    "HUSKY=0 git push",
    "timeout 600 git push --no-verify",
    "env HUSKY=0 timeout 60 git push",
    "pnpm run check && git push --no-verify origin x",
  ]) {
    assert.match(bash(command) ?? "", /pre-push hook/, command);
  }
  for (const command of ["git push -u origin feat", "git commit -m 'no-verify is banned'", "git push -n", "git log --no-verify"]) {
    assert.ok(bash(command) === null, command);
  }
});

test("a merge goes through scripts/merge-pr.sh", () => {
  assert.match(bash("gh pr merge 12 --squash") ?? "", /scripts\/merge-pr\.sh/);
  assert.match(refusal("mcp__t3-code__pull_request_merge", {}, false) ?? "", /scripts\/merge-pr\.sh/);
  assert.ok(bash("scripts/merge-pr.sh 12") === null);
  assert.ok(bash("gh pr view 12") === null);
});

test("vitest runs inside the cap where the cap works, and anywhere where it does not", () => {
  for (const command of ["pnpm exec vitest run src/a.test.ts", "npx vitest", "pnpm test", "pnpm run test -- x", "npm test", "cd src && vitest run", "pnpm run test:watch", "timeout 300 pnpm exec vitest run x", "nice -n 10 npx vitest", "env FOO=1 vitest run"]) {
    assert.match(bash(command) ?? "", /test:safe/, command);
    assert.ok(bash(command, false) === null, command);
  }
  for (const command of ["pnpm run test:safe -- src/a.test.ts", "pnpm run check", "pnpm run test:postgres", "grep -rn vitest src", "cat vitest.config.mts", "timeout 600 pnpm run test:safe -- x", "time pnpm run check"]) {
    assert.ok(bash(command) === null, command);
  }
});

test("other tools pass", () => {
  assert.ok(refusal("Edit", { file_path: "x" }, true) === null);
});

test("the hook blocks with exit 2 and its reason on stderr, and settings.json runs it before Bash and the merge tool", () => {
  const run = spawnSync("node", ["scripts/claude-tool-gate.mjs"], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "gh pr merge 3" } }),
    encoding: "utf8",
  });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /merge-pr\.sh/);
  const pass = spawnSync("node", ["scripts/claude-tool-gate.mjs"], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "ls" } }),
    encoding: "utf8",
  });
  assert.equal(pass.status, 0);
  const settings = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
  const pre = settings.hooks.PreToolUse as { matcher: string; hooks: { command: string }[] }[];
  const entry = pre.find((hook) => hook.hooks.some((h) => h.command.includes("scripts/claude-tool-gate.mjs")));
  assert.ok(entry, "settings.json has no PreToolUse hook for the tool gate");
  assert.match(entry.matcher, /Bash/);
  assert.match(entry.matcher, /pull_request_merge/);
});
