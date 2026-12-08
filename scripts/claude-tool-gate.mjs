#!/usr/bin/env node
// Claude Code PreToolUse hook (.claude/settings.json). It refuses the tool calls that skip a gate,
// and its message names the way that keeps it, so the rule reaches the agent when it matters
// instead of sitting in AGENTS.md:
//   - `git push` or `git commit` with --no-verify, HUSKY=0 or another core.hooksPath: the pre-push
//     hook runs the check.
//   - `gh pr merge` and T3's pull_request_merge: scripts/merge-pr.sh runs the merge gate first.
//   - vitest outside the memory cap, on a machine where the cap works: one test that prints a
//     whole DOM on a failed assertion has eaten all the RAM and killed the session.
// Contract (https://code.claude.com/docs/en/hooks, "PreToolUse"): JSON on stdin with tool_name and
// tool_input; exit 2 blocks the call and hands stderr to Claude. Pinned by src/guards/tool-gate.test.ts.
//
// The line is read as a shell reads it, closely enough for these rules: quoted text stays inside
// its word (a commit message that mentions --no-verify is not the flag), heredoc bodies are data,
// and a wrapper or a global option in front (timeout, env, git -C, pnpm --dir) does not hide the
// command. It is a guard against slips, not a sandbox: eval, aliases and scripts are not followed.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const MERGE =
  "Merge with scripts/merge-pr.sh <pr-number> (check out the PR head first: gh pr checkout <n>). It refuses non-main bases, drafts and conflicts and runs the merge gate (check, store tests, e2e, Lighthouse) before it merges. GitHub cannot enforce that on this plan.";
const NO_VERIFY =
  "Do not skip the git hooks: the pre-push hook runs `pnpm run check` on what leaves the machine. Fix what fails instead.";
const UNCAPPED =
  "Run tests inside the memory cap: `pnpm run test:safe <files>` (6 GB, systemd-run; no `--`, which makes vitest drop the file filter and run everything). Uncapped vitest has eaten all the RAM here when a failed assertion printed a whole DOM.";

/**
 * The simple commands a shell line runs, as unquoted words. `;`, `&`, `|`, newlines, parentheses
 * and backticks outside quotes end a command; a heredoc's body is skipped; `#` starts a comment; a
 * redirection and its target are not words. A `$(…)` is parsed as commands of its own, inside
 * double quotes too, so `"$(cat <<'EOF' … EOF)"` keeps the heredoc's quotes to itself.
 */
export function commands(line) {
  const out = [];
  parse(line, 0, false, out);
  return out;
}

/** Parses from `start` into `out`; inside a `$(`, stops at its `)` and returns that index. */
function parse(line, start, inSubstitution, out) {
  let words = [];
  let word = "";
  let inWord = false;
  let dropWord = false; // the next word is a redirection's target
  let depth = 0;
  const pendingHeredocs = [];
  const endWord = () => {
    if (inWord && !dropWord) words.push(word);
    if (inWord) dropWord = false;
    word = "";
    inWord = false;
  };
  const endCommand = () => {
    endWord();
    dropWord = false;
    if (words.length > 0) out.push(words);
    words = [];
  };
  let i = start;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === "'") {
      const close = line.indexOf("'", i + 1);
      const end = close === -1 ? line.length : close;
      word += line.slice(i + 1, end);
      inWord = true;
      i = end;
    } else if (c === '"') {
      inWord = true;
      for (i++; i < line.length && line[i] !== '"'; i++) {
        if (line[i] === "\\" && i + 1 < line.length && '"\\$`\n'.includes(line[i + 1])) {
          i++;
          if (line[i] !== "\n") word += line[i];
        } else if (line[i] === "$" && line[i + 1] === "(") {
          i = parse(line, i + 2, true, out);
        } else {
          word += line[i];
        }
      }
    } else if (c === "$" && line[i + 1] === "(") {
      inWord = true;
      i = parse(line, i + 2, true, out);
    } else if (c === "\\") {
      if (line[i + 1] === "\n") i++;
      else if (i + 1 < line.length) {
        word += line[++i];
        inWord = true;
      }
    } else if (c === "#" && !inWord) {
      while (i + 1 < line.length && line[i + 1] !== "\n") i++;
    } else if (c === "<" && line[i + 1] === "<" && line[i + 2] !== "<") {
      // `<<EOF`, `<<-EOF`, `<< 'EOF'`: note the delimiter; the body starts after this line.
      endWord();
      const stripTabs = line[i + 2] === "-";
      i += stripTabs ? 2 : 1;
      while (line[i + 1] === " " || line[i + 1] === "\t") i++;
      let delimiter = "";
      while (i + 1 < line.length && !/[\s;&|<>()]/.test(line[i + 1])) delimiter += line[++i];
      pendingHeredocs.push({ delimiter: delimiter.replace(/['"\\]/g, ""), stripTabs });
    } else if (c === ">" || c === "<" || (c === "&" && line[i + 1] === ">")) {
      // A redirection (`>f`, `2>&1`, `&>f`, `<<<word`): a file descriptor before it, the
      // operator and its target are not words of the command.
      if (inWord && /^\d+$/.test(word)) {
        word = "";
        inWord = false;
      } else endWord();
      while (i + 1 < line.length && "<>&|".includes(line[i + 1])) i++;
      dropWord = true;
    } else if (c === "\n") {
      endCommand();
      for (const { delimiter, stripTabs } of pendingHeredocs.splice(0)) {
        while (i < line.length) {
          const next = line.indexOf("\n", i + 1);
          const end = next === -1 ? line.length : next;
          const body = line.slice(i + 1, end);
          i = end;
          if ((stripTabs ? body.replace(/^\t+/, "") : body) === delimiter) break;
        }
      }
    } else if (c === "(") {
      endCommand();
      depth++;
    } else if (c === ")") {
      endCommand();
      if (inSubstitution && depth === 0) return i;
      depth = Math.max(0, depth - 1);
    } else if (";&|`".includes(c)) {
      endCommand();
    } else if (c === " " || c === "\t") {
      endWord();
    } else {
      word += c;
      inWord = true;
    }
  }
  endCommand();
  return i;
}

const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s;

/** Drops leading options from `words[from]` on; `withValue` lists the ones that take the next word. */
function skipOptions(words, from, withValue) {
  let i = from;
  while (i < words.length && words[i].startsWith("-") && words[i] !== "-" && words[i] !== "--") {
    if (withValue.includes(words[i])) i++;
    i++;
  }
  if (words[i] === "--") i++;
  return i;
}

// A wrapper runs the command after it. Each entry: the options that take a value, and how many
// plain words the wrapper itself takes before the command (timeout's duration).
const WRAPPERS = {
  timeout: [["-s", "--signal", "-k", "--kill-after"], 1],
  nice: [["-n", "--adjustment"], 0],
  ionice: [["-c", "--class", "-n", "--classdata", "-p", "-P", "-u"], 0],
  env: [["-u", "--unset", "-C", "--chdir", "-S", "--split-string"], 0],
  stdbuf: [["-i", "-o", "-e"], 0],
  time: [["-f", "--format", "-o", "--output"], 0],
  command: [[], 0],
  exec: [["-a"], 0],
  nohup: [[], 0],
  sudo: [["-u", "-g", "-C", "-D", "-h", "-p", "-r", "-t", "-U"], 0],
};

// Words that start a compound command or negate one; the command follows them (`do vitest run`).
const KEYWORDS = new Set(["if", "then", "else", "elif", "do", "while", "until", "!", "{"]);

/** The program a command runs, its arguments, and the variables set for it. */
function resolve(words, exported) {
  const env = new Map(exported);
  let i = 0;
  for (;;) {
    const assignment = words[i]?.match(ASSIGNMENT);
    if (assignment) {
      env.set(assignment[1], assignment[2]);
      i++;
      continue;
    }
    if (words[i] !== undefined && KEYWORDS.has(words[i])) {
      i++;
      continue;
    }
    const name = words[i] === undefined ? "" : basename(words[i]);
    // `command -v vitest` looks a name up; it does not run it.
    if (!Object.hasOwn(WRAPPERS, name) || (name === "command" && /^-[a-zA-Z]*[vV]/.test(words[i + 1] ?? ""))) break;
    const [withValue, operands] = WRAPPERS[name];
    i = skipOptions(words, i + 1, withValue) + operands;
  }
  return { program: words[i] === undefined ? "" : basename(words[i]), args: words.slice(i + 1), env };
}

// git's global options that take the next word (`git -C dir push`).
const GIT_GLOBAL_VALUE = ["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env", "--exec-path"];
// `git commit` options that take the next word; their value is text, never a flag.
const COMMIT_VALUE = ["--message", "--file", "--author", "--date", "--reuse-message", "--reedit-message", "--fixup", "--squash", "--template", "--cleanup", "--trailer", "--pathspec-from-file"];

function skipsHooks(args, env) {
  if (env.get("HUSKY") === "0") return true;
  const hooksPath = (value) => /^core\.hookspath=/i.test(value ?? "");
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) {
    if (((args[i] === "-c" || args[i] === "--config-env") && hooksPath(args[i + 1])) || hooksPath(args[i].replace(/^--config-env=/, ""))) {
      return true;
    }
    if (GIT_GLOBAL_VALUE.includes(args[i])) i++;
    i++;
  }
  const sub = args[i];
  if (sub !== "push" && sub !== "commit") return false;
  for (let j = i + 1; j < args.length; j++) {
    const arg = args[j];
    if (arg === "--") break;
    if (arg === "--no-verify") return true;
    if (sub !== "commit") continue;
    if (COMMIT_VALUE.includes(arg)) {
      j++;
    } else if (/^-[^-]/.test(arg)) {
      // A cluster: `-nm msg`, `-am msg`, `-mmsg`. A letter that takes a value ends the cluster,
      // with the value either the rest of it or the next word.
      for (let k = 1; k < arg.length; k++) {
        if (arg[k] === "n") return true;
        if ("mFCct".includes(arg[k])) {
          if (k === arg.length - 1) j++;
          break;
        }
        if ("Su".includes(arg[k])) break;
      }
    }
  }
  return false;
}

function mergesPr(args) {
  const plain = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-R" || args[i] === "--repo") i++;
    else if (!args[i].startsWith("-")) plain.push(args[i]);
  }
  return plain[0] === "pr" && plain[1] === "merge";
}

const PNPM_VALUE = ["-C", "--dir", "--filter", "-F", "--filter-prod", "--workspace-dir", "--reporter", "--loglevel", "--prefix", "--cwd", "--workspace"];
const TEST_SCRIPTS = ["test", "test:watch"];

function runsVitest(program, args) {
  if (program === "vitest") return true;
  if (program === "npx" || program === "bunx") {
    const i = skipOptions(args, 0, ["-p", "--package", "-c", "--call"]);
    return args[i] !== undefined && basename(args[i]) === "vitest";
  }
  if (program === "pnpm" || program === "npm" || program === "yarn" || program === "bun") {
    const i = skipOptions(args, 0, PNPM_VALUE);
    const sub = args[i];
    if (sub === "exec" || sub === "dlx" || sub === "x") {
      const j = skipOptions(args, i + 1, PNPM_VALUE);
      return args[j] !== undefined && basename(args[j]) === "vitest";
    }
    if (sub === "run" || sub === "run-script") {
      const j = skipOptions(args, i + 1, PNPM_VALUE);
      return TEST_SCRIPTS.includes(args[j]);
    }
    if (program === "bun") return false; // `bun test` is bun's own runner
    return sub === "vitest" || sub === "t" || sub === "tst" || TEST_SCRIPTS.includes(sub);
  }
  return false;
}

/**
 * Why this call is refused, or null. `capped` says whether systemd-run's memory cap works here: a
 * boolean, or a function asked only once a command would run vitest (the probe costs a process).
 */
export function refusal(toolName, toolInput, capped) {
  if (toolName === "mcp__t3-code__pull_request_merge") return MERGE;
  if (toolName !== "Bash") return null;
  const capWorksHere = typeof capped === "function" ? capped : () => capped;
  const shell = new Map(); // `HUSKY=0` on its own line: a shell variable, exported by a later `export HUSKY`
  const exported = new Map();
  for (const words of commands(String(toolInput?.command ?? ""))) {
    const assignments = words.map((word) => word.match(ASSIGNMENT));
    if (assignments.every(Boolean)) {
      for (const [, name, value] of assignments) (exported.has(name) ? exported : shell).set(name, value);
      continue;
    }
    if (words[0] === "export") {
      for (const word of words.slice(1)) {
        const assignment = word.match(ASSIGNMENT);
        if (assignment) exported.set(assignment[1], assignment[2]);
        else if (shell.has(word)) exported.set(word, shell.get(word));
      }
      continue;
    }
    const { program, args, env } = resolve(words, exported);
    if (program === "git" && skipsHooks(args, env)) return NO_VERIFY;
    if (program === "gh" && mergesPr(args)) return MERGE;
    if (runsVitest(program, args) && capWorksHere()) return UNCAPPED;
  }
  return null;
}

function capWorks() {
  if (process.env.NAPTAP_TOOL_GATE_CAPPED !== undefined) return process.env.NAPTAP_TOOL_GATE_CAPPED === "1";
  if (process.env.CI) return false;
  const probe = spawnSync("systemd-run", ["--user", "--scope", "-q", "true"], { stdio: "ignore", timeout: 5_000 });
  return probe.status === 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {};
  } catch {
    process.exit(0);
  }
  const reason = refusal(input.tool_name, input.tool_input, capWorks);
  if (reason) {
    process.stderr.write(reason + "\n");
    process.exit(2);
  }
}
