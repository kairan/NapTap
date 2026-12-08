#!/usr/bin/env node
// Claude Code PreToolUse hook (.claude/settings.json). It refuses the tool calls that skip a gate,
// and its message names the way that keeps it, so the rule reaches the agent when it matters
// instead of sitting in AGENTS.md:
//   - `git push` or `git commit` with --no-verify (or HUSKY=0): the pre-push hook runs the check.
//   - `gh pr merge` and T3's pull_request_merge: scripts/merge-pr.sh runs the merge gate first.
//   - vitest outside the memory cap, on a machine where the cap works: one test that prints a
//     whole DOM on a failed assertion has eaten all the RAM and killed the session.
// Contract (https://code.claude.com/docs/en/hooks, "PreToolUse"): JSON on stdin with tool_name and
// tool_input; exit 2 blocks the call and hands stderr to Claude. Pinned by src/guards/tool-gate.test.ts.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const MERGE =
  "Merge with scripts/merge-pr.sh <pr-number> (check out the PR head first: gh pr checkout <n>). It refuses non-main bases, drafts and conflicts and runs the merge gate (check, store tests, e2e, Lighthouse) before it merges. GitHub cannot enforce that on this plan.";
const NO_VERIFY =
  "Do not skip the git hooks: the pre-push hook runs `pnpm run check` on what leaves the machine. Fix what fails instead.";
const UNCAPPED =
  "Run tests inside the memory cap: `pnpm run test:safe -- <files>` (6 GB, systemd-run). Uncapped vitest has eaten all the RAM here when a failed assertion printed a whole DOM.";

const WRAPPER =
  /^(?:timeout(?:\s+-\S+)*\s+\S+|nice(?:\s+-n\s*\S+|\s+-\d+)?|ionice(?:\s+-\S+)*|env(?:\s+-\S+)*|time|command|exec|nohup)\s+/;

/** The commands a shell line runs, each without its leading VAR=value assignments and wrappers. */
export function commands(line) {
  return line
    .split(/&&|\|\||[;|&\n]/)
    .map((part) => part.trim().replace(/^\(+/, ""))
    .map((part) => {
      const env = [];
      let rest = part;
      // Assignments and wrappers come in any order (`env HUSKY=0 timeout 60 git push`); a wrapper
      // runs the command after it.
      for (;;) {
        const assignment = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)=(\S*)\s*/);
        const wrapper = rest.match(WRAPPER);
        if (assignment) env.push(assignment[1] + "=" + assignment[2]);
        const m = assignment ?? wrapper;
        if (!m) break;
        rest = rest.slice(m[0].length);
      }
      return { env, text: rest };
    })
    .filter((command) => command.text.length > 0);
}

function runsVitest(text) {
  return (
    /^(npx|bunx|pnpm\s+(exec|dlx)|pnpm|yarn)?\s*vitest(\s|$)/.test(text) ||
    /^(pnpm|npm|yarn)\s+(run\s+)?test(:watch)?(\s|$)/.test(text)
  );
}

/** Why this call is refused, or null. `capped` says whether systemd-run's memory cap works here. */
export function refusal(toolName, toolInput, capped) {
  if (toolName === "mcp__t3-code__pull_request_merge") return MERGE;
  if (toolName !== "Bash") return null;
  const line = String(toolInput?.command ?? "");
  for (const { env, text } of commands(line)) {
    const git = text.match(/^git\s+(?:-\S+\s+)*(push|commit)\b(.*)$/);
    if (git && (/(^|\s)--no-verify(\s|$)/.test(git[2]) || (git[1] === "commit" && /(^|\s)-[a-zA-Z]*n[a-zA-Z]*(\s|$)/.test(git[2])))) {
      return NO_VERIFY;
    }
    if (git && env.some((assignment) => /^HUSKY=0$/.test(assignment))) return NO_VERIFY;
    if (/^gh\s+pr\s+merge(\s|$)/.test(text)) return MERGE;
    if (capped && runsVitest(text)) return UNCAPPED;
  }
  return null;
}

function capWorks() {
  if (process.env.NAPTAP_TOOL_GATE_CAPPED !== undefined) return process.env.NAPTAP_TOOL_GATE_CAPPED === "1";
  if (process.env.CI) return false;
  const probe = spawnSync("systemd-run", ["--user", "--scope", "-q", "true"], { stdio: "ignore", timeout: 5_000 });
  return probe.status === 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    process.exit(0);
  }
  const needsProbe = input.tool_name === "Bash" && /vitest|test/.test(String(input.tool_input?.command ?? ""));
  const reason = refusal(input.tool_name, input.tool_input, needsProbe ? capWorks() : false);
  if (reason) {
    process.stderr.write(reason + "\n");
    process.exit(2);
  }
}
