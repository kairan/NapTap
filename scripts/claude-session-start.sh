#!/usr/bin/env bash
# Claude Code SessionStart hook: tell the agent when its checkout is behind origin/main, so new
# work does not start from old code. It only reports: moving a branch is the agent's decision.
#
# Contract (https://code.claude.com/docs/en/hooks, "SessionStart"): on exit 0, stdout is added to
# the session's context. Silent when there is nothing to say. The time limit is the hook's own
# `timeout` in .claude/settings.json (macOS has no `timeout` command).
set -uo pipefail

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
git remote get-url origin >/dev/null 2>&1 || exit 0

# Never wait for a password or a host key.
fetched=1
GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh} -o BatchMode=yes -o ConnectTimeout=5" \
  git fetch --quiet origin main >/dev/null 2>&1 || fetched=0

if [ "$fetched" = 0 ]; then
  echo "Could not fetch origin/main, so this checkout may be behind it. Run \`git fetch origin\` before new work."
fi

behind=$(git rev-list --count HEAD..origin/main 2>/dev/null) || exit 0
[ "$behind" -gt 0 ] || exit 0

branch=$(git symbolic-ref --quiet --short HEAD || echo "a detached HEAD")
echo "This checkout ($branch) is $behind commit(s) behind origin/main. Before new work, start from origin/main; on a branch with work in progress, bring main in before the pull request."
