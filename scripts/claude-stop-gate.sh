#!/usr/bin/env bash
# Claude Code Stop hook: do not let the agent stop while `pnpm run check` fails.
#
# Contract (https://code.claude.com/docs/en/hooks, "Stop"):
#   stdin  JSON with session_id, cwd, stop_hook_active, last_assistant_message, ...
#   exit 0 lets Claude stop; exit 2 blocks the stop and feeds stderr to Claude as the reason.
#
# State lives in this worktree's own git dir, so worktrees never share it:
#   claude-check-pass    fingerprint of the last tree that passed
#   claude-check-blocks  consecutive blocks so far (loop guard)
set -uo pipefail

MAX_BLOCKS=3
TAIL_LINES=60

input=$(cat || true)
retry=false
if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then retry=true; fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
git_dir=$(git rev-parse --absolute-git-dir)
pass_file="$git_dir/claude-check-pass"
blocks_file="$git_dir/claude-check-blocks"
cd "$(git rev-parse --show-toplevel)" || exit 0

# Untracked, non-ignored files, NUL-separated.
untracked() { git ls-files --others --exclude-standard -z; }

# Pure read-only session: tree identical to origin/main and nothing untracked.
if git rev-parse --verify -q origin/main >/dev/null \
  && git diff --quiet origin/main -- \
  && [ -z "$(untracked | tr -d '\0')" ]; then
  rm -f "$blocks_file"
  exit 0
fi

# Fingerprint = HEAD + tracked changes vs HEAD + untracked file names and contents.
# Hashed with git itself, so it works without GNU xargs or sha256sum. Gitignored
# inputs (next-env.d.ts, .next/types) are left out: the check regenerates them.
fingerprint=$(
  {
    git rev-parse HEAD 2>/dev/null
    git diff HEAD 2>/dev/null
    untracked | tr '\0' '\n' | while IFS= read -r f; do
      printf '%s %s\n' "$(git hash-object -- "$f")" "$f"
    done
  } | git hash-object --stdin
)

if [ -f "$pass_file" ] && [ "$(cat "$pass_file")" = "$fingerprint" ]; then
  rm -f "$blocks_file"
  exit 0 # nothing changed since the last passing check
fi

log=$(mktemp)
trap 'rm -f "$log"' EXIT
NO_COLOR=1 pnpm run check >"$log" 2>&1
status=$?

if [ "$status" -eq 0 ]; then
  printf '%s\n' "$fingerprint" >"$pass_file"
  rm -f "$blocks_file"
  exit 0
fi

blocks=$(cat "$blocks_file" 2>/dev/null || echo 0)
case "$blocks" in '' | *[!0-9]*) blocks=0 ;; esac

if [ "$blocks" -ge "$MAX_BLOCKS" ]; then
  # The agent could not fix it. Let it stop and tell the user instead of looping.
  rm -f "$blocks_file"
  printf '{"systemMessage":"pnpm run check still fails after %s blocked stops; letting Claude stop. Fix it before pushing."}\n' "$MAX_BLOCKS"
  exit 0
fi

printf '%s\n' "$((blocks + 1))" >"$blocks_file"
{
  echo "pnpm run check FAILED (exit $status). Fix it before finishing; do not stop with a red check."
  echo "Block $((blocks + 1)) of $MAX_BLOCKS$([ "$retry" = true ] && echo ', still failing after your last attempt')."
  echo "--- last $TAIL_LINES lines of output ---"
  sed 's/\x1b\[[0-9;]*[A-Za-z]//g' "$log" | tail -n "$TAIL_LINES"
} >&2
exit 2
