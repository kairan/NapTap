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
  for (const command of ["pnpm run test:safe src/a.test.ts", "pnpm run check", "pnpm run test:postgres", "grep -rn vitest src", "cat vitest.config.mts", "timeout 600 pnpm run test:safe -- x", "time pnpm run check"]) {
    assert.ok(bash(command) === null, command);
  }
});

test("a wrapper, a global option, a path or an export in front does not hide the command", () => {
  for (const command of [
    "git -C /repo push --no-verify",
    "git -c core.hooksPath=/dev/null push",
    "git --config-env=core.hooksPath=X commit -m x",
    "export HUSKY=0 && git push",
    'HUSKY="0" git push',
    "timeout -s KILL 60 git push --no-verify",
    "env -u FOO git push --no-verify",
    'git commit -m "a\nb" --no-verify',
    "echo $(git push --no-verify)",
  ]) {
    assert.match(bash(command) ?? "", /pre-push hook/, command);
  }
  assert.match(bash("/usr/bin/gh pr merge 12") ?? "", /merge-pr\.sh/);
  assert.match(bash("gh -R kairan/NapTap pr merge 12") ?? "", /merge-pr\.sh/);
  for (const command of ['NODE_OPTIONS="--a --b" vitest run', "./node_modules/.bin/vitest run", "pnpm --dir . test", "npm run-script test", "yarn exec vitest"]) {
    assert.match(bash(command) ?? "", /test:safe/, command);
  }
});

test("quoted text and heredoc bodies are data, not commands", () => {
  for (const command of [
    'git commit -m "ban --no-verify in hook"',
    'git commit -m "handle nice -n 10"',
    'git commit -m "Update\n\ngh pr merge is blocked"',
    'gh pr create --body "Run:\npnpm test\n"',
    "git commit -F - <<'EOF'\nfix: refuse vitest run and git push --no-verify\nEOF\ngit log -1",
    "python3 - <<EOF\nprint('pnpm test; vitest run')\nEOF",
    "echo 'gh pr merge 3' # and vitest run",
    "git commit -am 'pnpm test'",
  ]) {
    assert.ok(bash(command) === null, command);
  }
  // A command after the heredoc still counts.
  assert.match(bash("cat > x <<'EOF'\nhello\nEOF\ngit push --no-verify") ?? "", /pre-push hook/);
});

test("compound commands, redirections, $(…) and shell variables do not hide the command", () => {
  for (const command of [
    'cat <<< "hello"\ngit push --no-verify',
    'echo "$(git push --no-verify)"',
    "git --config-env core.hooksPath=X push",
    "if true; then git push --no-verify; fi",
    "{ git push --no-verify; }",
    "git push &>/dev/null --no-verify",
    "git push --no-verify>/dev/null",
    "HUSKY=0; export HUSKY; git push",
    'git push "--no-\\\nverify"',
  ]) {
    assert.match(bash(command) ?? "", /pre-push hook/, command);
  }
  for (const command of ["for f in a.test.ts; do vitest run $f; done", "! vitest run", "2>/dev/null vitest run", "npm --prefix . test", "pnpm t", "npm tst"]) {
    assert.match(bash(command) ?? "", /test:safe/, command);
  }
});

test("everyday commands pass: a $(cat <<'EOF') message with quotes in it, redirections, lookups", () => {
  for (const command of [
    "git commit -m \"$(cat <<'EOF'\nfix: refuse \"git push --no-verify origin\" in hook\nEOF\n)\"",
    "gh pr create --title x --body \"$(cat <<'EOF'\nRun `pnpm test` and \"vitest run\"; never --no-verify.\nEOF\n)\"",
    "command -v vitest",
    "cat <<EOF\n\tEOF\ngit push --no-verify\nEOF",
    "pnpm run check 2>&1 | tail -5",
    "git log --oneline -3 > /tmp/x",
    "toString -a",
  ]) {
    assert.ok(bash(command) === null, command);
  }
});

test("tests, arrays, case patterns and arithmetic are read as what they are", () => {
  for (const command of [
    'if [[ "$cmd" =~ (vitest|jest) ]]; then echo blocked; fi',
    "bins=(vitest playwright)",
    'case "$x" in\n  vitest) echo ok ;;\nesac',
    'x="$(case $a in foo) echo "use; vitest run";; esac)"',
    "command -p -v vitest",
    "echo $(( 1 << 3 ))",
    "(cd src && ls) && echo done",
  ]) {
    assert.ok(bash(command) === null, command);
  }
  for (const command of [
    'x="$(case $a in foo) git push --no-verify;; esac)"',
    "if (( 1 << 3 )); then\n  git push --no-verify\nfi",
    'echo "$( (echo a); git push --no-verify )"',
    "cat <<-EOF\n\thello\n\tEOF\ngit push --no-verify",
  ]) {
    assert.match(bash(command) ?? "", /pre-push hook/, command);
  }
  assert.match(bash("case $1 in a|b) vitest run;; esac") ?? "", /test:safe/);
  assert.match(bash("command vitest") ?? "", /test:safe/);
});

test("a variable set inside a block or after its export still reaches git", () => {
  for (const command of ["if true; then export HUSKY=0; fi; git push", "{ HUSKY=0; export HUSKY; git push; }", "export HUSKY=1; HUSKY=0; git push"]) {
    assert.match(bash(command) ?? "", /pre-push hook/, command);
  }
  assert.ok(bash("HUSKY=0; git push") === null, "an unexported shell variable does not reach git");
});

test("a shell's -c script is checked like the line itself", () => {
  for (const [command, reason] of [
    ['timeout 60 bash -c "cd src && pnpm test"', /test:safe/],
    ["sh -c 'git push --no-verify'", /pre-push hook/],
    ["bash -lc 'vitest run x'", /test:safe/],
    ["HUSKY=0 bash -c 'git push'", /pre-push hook/],
  ] as const) {
    assert.match(bash(command) ?? "", reason, command);
  }
  assert.ok(bash("bash -c 'pnpm run check'") === null);
  assert.ok(bash("bash scripts/check.sh") === null);
});

test("deep nesting stops the parse instead of crashing the hook", () => {
  assert.doesNotThrow(() => bash("$(".repeat(5000)));
});

test("the cap is probed only when a command would run vitest", () => {
  let probes = 0;
  const probe = () => {
    probes++;
    return true;
  };
  assert.ok(refusal("Bash", { command: 'git commit -m "fix test"' }, probe) === null);
  assert.equal(probes, 0);
  assert.match(refusal("Bash", { command: "pnpm t" }, probe) ?? "", /test:safe/);
  assert.equal(probes, 1);
});

test("the advice names a test:safe call that keeps the file filter", () => {
  assert.doesNotMatch(bash("vitest") ?? "", /test:safe -- /);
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
