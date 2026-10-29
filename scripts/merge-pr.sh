#!/usr/bin/env bash
# Merge a PR only when it is safe. GitHub cannot enforce this on a private repo
# on the free plan, so this script is the gate.
#
#   scripts/merge-pr.sh <pr-number> [--dry-run]
#
# Refuses unless: the PR is open, based on main, not a draft, has no merge
# conflicts, and every check of the CI workflow on its head passed. Cancelled,
# skipped, and missing checks are not a pass. Vercel's deployment status must
# pass too, except when Vercel reports "Deployment was blocked" (it refused to
# build, so the status says nothing about the code) or while the project is
# paused (the production site answers DEPLOYMENT_PAUSED; a paused project blocks
# every deployment, so the status is red on every PR). Other apps' checks do
# not gate the merge. Then squash-merges and verifies the merge commit landed
# on origin/main. --dry-run stops before the merge.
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

# Right after a push GitHub reports "no checks reported" until the workflow
# registers. Some other check can show up first; that is not the CI workflow
# (the workflow named CI in .github/workflows/ci.yml). Retry until that
# workflow is listed, for up to ~2 minutes.
echo "merge-pr: waiting for the CI workflow to register on the PR head..."
deadline=$((SECONDS + ${MERGE_PR_REGISTER_TIMEOUT:-120}))
while :; do
  rc=0
  out=$(gh pr checks "$pr" --json workflow --jq '.[].workflow' 2>&1) || rc=$?
  if [ "$rc" -ne 0 ]; then
    if printf '%s' "$out" | grep -qi "no checks reported"; then
      [ "$SECONDS" -lt "$deadline" ] || die "no CI checks were reported on PR #$pr after ${MERGE_PR_REGISTER_TIMEOUT:-120}s. Is the workflow running? Do not merge unchecked work."
      sleep 10
      continue
    fi
    die "could not read checks on PR #$pr: $out"
  fi
  if printf '%s\n' "$out" | grep -qx 'CI'; then
    break
  fi
  [ "$SECONDS" -lt "$deadline" ] || die "the CI workflow did not register on PR #$pr after ${MERGE_PR_REGISTER_TIMEOUT:-120}s. Other checks were reported, but not CI. Do not merge unchecked work."
  sleep 10
done

# Only the CI workflow's checks and Vercel's are waited on (gh pr checks --watch
# would wait on, and fail for, every app's checks). Stops at the first CI failure.
echo "merge-pr: watching the CI workflow and Vercel..."
ci_deadline=$((SECONDS + ${MERGE_PR_CI_TIMEOUT:-1800}))
next_note=0
read_error=""
while :; do
  read_error=""
  buckets=$(gh pr checks "$pr" --json workflow,bucket --jq '[.[] | select(.workflow == "CI") | .bucket] | join(" ")' 2>&1) || { read_error="$buckets"; buckets=""; }
  case " $buckets " in
    *" fail "* | *" cancel "*) die "CI failed or was cancelled on PR #$pr. Fix it, push, and rerun. See: gh pr checks $pr" ;;
  esac
  vercel_bucket=$(gh pr checks "$pr" --json name,bucket --jq '[.[] | select(.name == "Vercel") | .bucket] | first // ""' 2>/dev/null) || vercel_bucket=""
  # Empty CI is a failed read, not a pass: keep waiting.
  case " $buckets " in
    "  ") ;;
    *" pending "*) ;;
    *) [ "$vercel_bucket" = "pending" ] || break ;;
  esac
  if [ "$SECONDS" -ge "$ci_deadline" ]; then
    case " $buckets " in
      "  ") die "could not read the checks on PR #$pr within ${MERGE_PR_CI_TIMEOUT:-1800}s${read_error:+: $read_error}. Is gh authenticated? See: gh pr checks $pr" ;;
      *" pending "*) die "CI did not finish on PR #$pr within ${MERGE_PR_CI_TIMEOUT:-1800}s. See: gh pr checks $pr" ;;
      *) die "Vercel is still pending on PR #$pr after ${MERGE_PR_CI_TIMEOUT:-1800}s (CI itself passed). See: gh pr checks $pr" ;;
    esac
  fi
  # A line every 30 s, so a silent wait is never mistaken for a hang.
  if [ "$SECONDS" -ge "$next_note" ]; then
    echo "merge-pr: still waiting (CI: ${buckets:-unreadable${read_error:+, $read_error}}; Vercel: ${vercel_bucket:-not reported})"
    next_note=$((SECONDS + 30))
  fi
  sleep 10
done

# A cancelled or skipped run is not a pass. Require the CI workflow and a pass on
# every one of its checks; other apps' checks are not looked at.
rc=0
verdict=$(gh pr checks "$pr" --json name,workflow,bucket --jq 'map(select(.workflow == "CI")) | if length == 0 then "no-ci" elif all(.bucket == "pass") then "pass" else [.[] | select(.bucket != "pass") | "\(.name) (\(.bucket))"] | join(", ") end' 2>&1) || rc=$?
if [ "$rc" -ne 0 ]; then
  die "could not read checks on PR #$pr: $verdict"
fi
case "$verdict" in
  pass) ;;
  no-ci) die "the CI workflow is not reported on PR #$pr. Do not merge unchecked work. See: gh pr checks $pr" ;;
  *) die "CI on PR #$pr did not pass: $verdict. Cancelled and skipped checks are not a pass. See: gh pr checks $pr" ;;
esac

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

# A push during the wait would make the green result stale.
now_sha=$(field headRefOid .headRefOid)
[ "$now_sha" = "$head_sha" ] || die "PR #$pr head moved from ${head_sha:0:7} to ${now_sha:0:7} while CI ran. Rerun so the new head is checked."

# --match-head-commit pins the head but not the base: a retarget during the
# wait would merge into the new base.
now_base=$(field baseRefName .baseRefName)
[ "$now_base" = "main" ] || die "PR #$pr was retargeted to '$now_base' while CI ran. Fix: gh pr edit $pr --base main, then rerun."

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
else
  die "PR #$pr is MERGED as ${merge_sha:0:7} but that commit is not on origin/main. Investigate before continuing."
fi
