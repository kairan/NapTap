#!/usr/bin/env bash
# The merge gate: everything CI used to run on a pull request, run here on the exact commit
# that is about to land. scripts/merge-pr.sh calls it; run it by hand to see what a merge
# would ask for.
#
#   scripts/merge-gate.sh <commit-sha>
#
# Refuses unless this checkout is clean and at <commit-sha> (a gate that tested some other tree
# proves nothing). Then, stopping at the first failure:
#
#   1. pnpm run check            lint, typecheck, tests, build. Skipped when the pre-push hook
#                               already passed this tree (it leaves a marker in the shared git dir).
#                               Tests get 40% of CI's time limits (src/time-limit.mts), so a test
#                               near CI's limit fails here, not on main.
#   2. pnpm run test:postgres    only when the branch touches the store (src/server, src/backup/server,
#                               src/inbox/server, src/reminders/server, migrations/). Uses NAPTAP_TEST_DATABASE_URL if
#                               set, else starts a postgres:17 container, else refuses.
#   3. pnpm run e2e              Playwright smoke tests on the production build.
#   4. pnpm run lighthouse       performance, accessibility and best-practices budgets.
#
# The build from step 1 is reused by steps 3 and 4 only when step 1 ran in this process; otherwise
# they build first, so an old .next never certifies new source (see src/guards/reuse-build.test.ts).
# A pass is remembered per tree in the shared git dir, so a rerun after a slow Vercel wait or a
# failed network call does not repeat the browser steps.
#
# MERGE_GATE_BASE is the ref the branch is compared with to decide whether it touches the store
# (default origin/main).
set -euo pipefail

die() {
  echo "merge-gate: refusing: $*" >&2
  exit 1
}

sha="${1:-}"
[ -n "$sha" ] && [ $# -eq 1 ] || {
  echo "usage: scripts/merge-gate.sh <commit-sha>" >&2
  exit 64
}

cd "$(dirname "$0")/.."

head=$(git rev-parse HEAD)
[ "$head" = "$(git rev-parse --verify "$sha^{commit}" 2>/dev/null || echo none)" ] ||
  die "this checkout is at ${head:0:7}, not ${sha:0:7}. Check out the commit being merged first (for a PR: gh pr checkout <number>), and pull if the branch moved."
if ! git diff --quiet HEAD -- || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  die "the working tree has uncommitted or untracked files. The gate certifies a commit, not a tree plus edits: commit, stash or remove them."
fi

common_dir=$(cd "$(git rev-parse --git-common-dir)" && pwd)
tree=$(git rev-parse "HEAD^{tree}")
check_marker="$common_dir/gate-passed/$tree" # written by scripts/pre-push-gate.sh too
full_dir="$common_dir/merge-gate-passed"
mkdir -p "$common_dir/gate-passed" "$full_dir"

base="${MERGE_GATE_BASE:-origin/main}"
if [ "$base" = origin/main ]; then
  git fetch --quiet origin main || die "could not fetch origin/main to see what this branch changes."
fi
git rev-parse --verify -q "$base^{commit}" >/dev/null || die "cannot find $base to compare against."
needs_postgres=0
if git diff --name-only "$base"...HEAD | grep -Eq '^(src/server/|src/backup/server/|src/inbox/server/|src/reminders/server/|migrations/)'; then
  needs_postgres=1
fi

if [ "$needs_postgres" = 1 ]; then
  if [ -e "$full_dir/$tree.postgres" ]; then
    echo "merge-gate: ${head:0:7} already passed the full gate, Postgres included."
    exit 0
  fi
elif [ -e "$full_dir/$tree.postgres" ] || [ -e "$full_dir/$tree" ]; then
  echo "merge-gate: ${head:0:7} already passed the full gate."
  exit 0
fi

# The e2e servers and Lighthouse's use fixed ports. Playwright reuses a server it finds on 43124
# outside CI, which would test an old build, so a busy port is a refusal, not a surprise.
for port in 43124 43125 43126; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    die "port $port is in use (the e2e and Lighthouse servers need it). Stop that process first: ss -ltnp | grep $port"
  fi
done

step() { printf '\n==> merge-gate: %s\n' "$1"; }

fresh_build=0
if [ -e "$check_marker" ]; then
  echo "merge-gate: ${head:0:7} already passed pnpm run check (pre-push); not repeating it."
else
  step "pnpm run check"
  pnpm run check
  touch "$check_marker"
  fresh_build=1
fi

pg_container=""
cleanup() {
  if [ -n "$pg_container" ]; then
    docker rm -f "$pg_container" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [ "$needs_postgres" = 1 ]; then
  step "pnpm run test:postgres (this branch touches the store)"
  if [ -n "${NAPTAP_TEST_DATABASE_URL:-}" ]; then
    echo "merge-gate: using NAPTAP_TEST_DATABASE_URL."
  elif docker info >/dev/null 2>&1; then
    pg_container=$(docker run -d --rm -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=naptap_test -p 127.0.0.1::5432 postgres:17)
    ready=0
    for _ in $(seq 1 60); do
      if docker exec "$pg_container" pg_isready -U postgres -d naptap_test >/dev/null 2>&1; then
        ready=1
        break
      fi
      sleep 1
    done
    [ "$ready" = 1 ] || die "the postgres:17 container did not become ready in 60 s."
    port=$(docker port "$pg_container" 5432/tcp | head -1 | sed 's/.*://')
    # Not DATABASE_URL: the store tests must never be able to reach the app's database. They also
    # refuse any host but localhost and any database not named *_test.
    export NAPTAP_TEST_DATABASE_URL="postgres://postgres:postgres@localhost:$port/naptap_test"
  else
    die "this branch changes the store, so the real-Postgres tests must run, and there is no test database. Either set NAPTAP_TEST_DATABASE_URL to a local server's *_test database, or let your user run Docker (the gate then starts postgres:17 itself): docker info must work."
  fi
  pnpm run test:postgres
fi

# CI=1 makes Playwright start its own server on 43124 instead of reusing whatever answers there.
step "pnpm run e2e"
if [ "$fresh_build" = 1 ]; then
  CI=1 E2E_REUSE_BUILD=1 pnpm run e2e
else
  CI=1 pnpm run e2e
fi

step "pnpm run lighthouse"
# The strict budget is the gate's: a LIGHTHOUSE_SHARED_RUNNER left in the shell must not soften it.
unset LIGHTHOUSE_SHARED_RUNNER
if [ "$fresh_build" = 1 ]; then
  LIGHTHOUSE_REUSE_BUILD=1 pnpm run lighthouse
else
  pnpm run lighthouse
fi

if [ "$needs_postgres" = 1 ]; then
  touch "$full_dir/$tree.postgres"
else
  touch "$full_dir/$tree"
fi
printf '\n==> merge-gate: all steps passed on %s\n' "${head:0:7}"
