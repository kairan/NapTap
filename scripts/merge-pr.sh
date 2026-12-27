#!/usr/bin/env bash
# Merge a PR only when it is safe. GitHub cannot enforce this on a private repo
# on the free plan, so this script is the gate.
#
#   scripts/merge-pr.sh <pr-number> [--dry-run]
#
# Refuses unless: the PR is open, based on main, not a draft, has no merge
# conflicts, and the local gate (scripts/merge-gate.sh: check, store tests when the
# branch touches the store, e2e, Lighthouse) passes on the PR's head commit in this
# checkout. CI does not run on pull requests any more; it runs once on main after
# the merge, as a backstop. Vercel's deployment status must pass too, except when
# Vercel reports "Deployment was blocked" (it refused to build, so the status says
# nothing about the code) or while the project is paused (the production site
# answers DEPLOYMENT_PAUSED; a paused project blocks every deployment, so the
# status is red on every PR). Other apps' checks do not gate the merge. Then
# squash-merges and verifies the merge commit landed on origin/main. --dry-run
# stops before the merge (the gate still runs).
# MERGE_PR_VERCEL_URL is the production URL probed for the pause.
set -euo pipefail

usage() {
  echo "usage: scripts/merge-pr.sh <pr-number> [--dry-run]" >&2
  exit 64
}

die() {
  echo "merge-pr: refusing: $*" >&2
  exit 1
}

pr=""
dry_run=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=1 ;;
    -*) usage ;;
    *) [ -z "$pr" ] && pr="$arg" || usage ;;
  esac
done
case "$pr" in '' | *[!0-9]*) usage ;; esac

command -v gh >/dev/null 2>&1 || die "the gh CLI is not installed"
cd "$(dirname "$0")/.."

field() { gh pr view "$pr" --json "$1" --jq "$2"; }

state=$(field state .state)
[ "$state" = "OPEN" ] || die "PR #$pr is $state, not OPEN"

base=$(field baseRefName .baseRefName)
if [ "$base" != "main" ]; then
  die "PR #$pr targets '$base', not main. Merging it there strands the work when '$base' is deleted or never lands on main. Fix:
  gh pr edit $pr --base main"
fi

[ "$(field isDraft .isDraft)" = "false" ] || die "PR #$pr is a draft. Fix: gh pr ready $pr"

# mergeable is computed lazily by GitHub and reads UNKNOWN at first.
mergeable=UNKNOWN
for _ in 1 2 3 4 5 6; do
  mergeable=$(field mergeable .mergeable)
  [ "$mergeable" != "UNKNOWN" ] && break
  sleep 5
done
case "$mergeable" in
  MERGEABLE) ;;
  CONFLICTING) die "PR #$pr has merge conflicts with main. Rebase or merge main into the branch, resolve them, push, and rerun." ;;
  *) die "GitHub has not computed mergeability for PR #$pr yet (got $mergeable). Rerun in a minute." ;;
esac

head_sha=$(field headRefOid .headRefOid)
echo "merge-pr: PR #$pr is open, based on main, not a draft, mergeable. Head ${head_sha:0:7}."

# The gate runs here, on exactly this commit, so what is merged is what was tested.
echo "merge-pr: running the local gate on ${head_sha:0:7} (scripts/merge-gate.sh)..."
gate_rc=0
bash scripts/merge-gate.sh "$head_sha" || gate_rc=$?
[ "$gate_rc" -eq 0 ] || die "the local gate failed on PR #$pr (exit $gate_rc). Fix it, push, and rerun. Nothing was merged."

# Vercel posts its status on the PR; give it time to leave "pending". Not reported is fine.
echo "merge-pr: waiting for Vercel, if it reports..."
vercel_deadline=$((SECONDS + ${MERGE_PR_VERCEL_TIMEOUT:-600}))
while :; do
  vercel_bucket=$(gh pr checks "$pr" --json name,bucket --jq '[.[] | select(.name == "Vercel") | .bucket] | first // ""' 2>/dev/null) || vercel_bucket=""
  [ "$vercel_bucket" = "pending" ] || break
  [ "$SECONDS" -lt "$vercel_deadline" ] || die "Vercel is still pending on PR #$pr after ${MERGE_PR_VERCEL_TIMEOUT:-600}s. See: gh pr checks $pr"
  sleep 10
done

# Vercel's deployment status: not reported, or passed, is fine. "Deployment was blocked" means
# Vercel refused to build, so the status says nothing about the code: ignored. Anything else
# refuses, unless the project is paused (then it is red on every PR, whatever the code).
vercel_check=$(gh pr checks "$pr" --json name,bucket,description --jq '[.[] | select(.name == "Vercel")] | first // {} | "\(.bucket // "")\t\(.description // "")"' 2>&1) || die "could not read checks on PR #$pr: $vercel_check"
vercel_bucket=${vercel_check%%$'\t'*}
vercel_description=${vercel_check#*$'\t'}
case "$vercel_bucket" in
  "" | pass) ;;
  *)
    if [ "$vercel_description" = "Deployment was blocked" ]; then
      echo "merge-pr: Vercel is $vercel_bucket, ignored: \"$vercel_description\" says nothing about the code."
    else
      # The default is this project's production alias. Capture the headers before grepping: with
      # `curl | grep -q` under pipefail, grep exiting early can SIGPIPE curl and fail a true match.
      vercel_url="${MERGE_PR_VERCEL_URL:-https://naptap.vercel.app}"
      vercel_headers=$(curl -sI --max-time 10 "$vercel_url" 2>/dev/null || true)
      if printf '%s' "$vercel_headers" | grep -qi '^x-vercel-error: *DEPLOYMENT_PAUSED'; then
        echo "merge-pr: Vercel is $vercel_bucket, ignored: the project is paused ($vercel_url answers DEPLOYMENT_PAUSED)."
      else
        die "the Vercel check on PR #$pr is $vercel_bucket (${vercel_description:-no description}), and the project is not paused ($vercel_url does not answer DEPLOYMENT_PAUSED). See: gh pr checks $pr"
      fi
    fi
    ;;
esac

# A push during the gate would make the green result stale.
now_sha=$(field headRefOid .headRefOid)
[ "$now_sha" = "$head_sha" ] || die "PR #$pr head moved from ${head_sha:0:7} to ${now_sha:0:7} while the gate ran. Rerun so the new head is checked."

# --match-head-commit pins the head but not the base: a retarget during the
# wait would merge into the new base.
now_base=$(field baseRefName .baseRefName)
[ "$now_base" = "main" ] || die "PR #$pr was retargeted to '$now_base' while the gate ran. Fix: gh pr edit $pr --base main, then rerun."

if [ "$dry_run" = 1 ]; then
  echo "merge-pr: --dry-run: every gate passed; would run: gh pr merge $pr --squash --match-head-commit $head_sha"
  exit 0
fi

echo "merge-pr: merging PR #$pr (squash)..."
gh pr merge "$pr" --squash --match-head-commit "$head_sha"

# Squash merges rewrite history, so the PR head is not an ancestor of main.
# Check the PR is MERGED and its merge commit is on origin/main instead.
state=$(field state .state)
[ "$state" = "MERGED" ] || die "after merging, PR #$pr is $state, not MERGED. Check it on GitHub."
merge_sha=$(field mergeCommit .mergeCommit.oid)
[ -n "$merge_sha" ] || die "PR #$pr is MERGED but GitHub reports no merge commit."
git fetch --quiet origin main
if git merge-base --is-ancestor "$merge_sha" origin/main; then
  echo "merge-pr: done. PR #$pr landed on origin/main as ${merge_sha:0:7}."
  # CI runs only now, and nobody else looks at it: the caller is usually an agent about to stop.
  # GitHub takes a few seconds to list the run, and `gh run watch` with no id fails.
  run_id=""
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
    run_id=$(gh run list --workflow ci.yml --commit "$merge_sha" --json databaseId --jq '.[0].databaseId // empty' 2>/dev/null) || run_id=""
    [ -z "$run_id" ] || break
    sleep 5
  done
  if [ -n "$run_id" ]; then
    echo "merge-pr: next, watch CI on main to the end, in the background, and report the result. A red run is a bug the gate missed:"
    echo "  gh run watch $run_id --exit-status"
  else
    echo "merge-pr: GitHub has not listed the CI run on main yet. Find it, watch it to the end and report the result:"
    echo "  gh run list --workflow ci.yml --commit $merge_sha"
  fi
else
  die "PR #$pr is MERGED as ${merge_sha:0:7} but that commit is not on origin/main. Investigate before continuing."
fi
