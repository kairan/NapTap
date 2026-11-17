#!/usr/bin/env bash
# Pre-push gate: run `pnpm run check` on every commit being pushed.
#
# Git passes "<local ref> <local sha> <remote ref> <remote sha>" lines on stdin.
# The check has to certify those commits, not the working tree: a red commit
# pushed with its fix still unstaged, or a new file never added, would
# otherwise pass here and fail in CI.
#
# - The commit is HEAD and the tree is clean (no tracked changes, no untracked
#   files): check in place, which reuses the .next build cache.
# - Anything else (another branch, or a dirty tree): check out the commit in a
#   temporary worktree with a copy-on-write clone of node_modules and check there.
#
# Passing trees are remembered in the shared git dir, so pushing the same tree
# again (from any worktree) is instant. scripts/merge-gate.sh reads the same
# marker, so both run the same check under the same rules: off GitHub Actions,
# test time limits are 40% of CI's (src/time-limit.mts), whatever CI is set to.
set -euo pipefail

zero=0000000000000000000000000000000000000000
shas=()
while read -r _local_ref local_sha _remote_ref _remote_sha; do
  [ "$local_sha" = "$zero" ] && continue # deleting a remote ref
  case " ${shas[*]-} " in *" $local_sha "*) ;; *) shas+=("$local_sha") ;; esac
done
[ "${#shas[@]}" -gt 0 ] || exit 0

root=$(git rev-parse --show-toplevel)
common_dir=$(cd "$(git rev-parse --git-common-dir)" && pwd)
passed_dir="$common_dir/gate-passed"
mkdir -p "$passed_dir"
cd "$root"

head=$(git rev-parse HEAD)
clean=false
if git diff --quiet HEAD -- && [ -z "$(git ls-files --others --exclude-standard)" ]; then
  clean=true
fi

tmp=""
cleanup() {
  if [ -n "$tmp" ]; then
    git worktree remove --force "$tmp/wt" >/dev/null 2>&1 || true
    rm -rf "$tmp"
  fi
}
trap cleanup EXIT

check_elsewhere() {
  local sha=$1
  # Not under .git: Vitest cannot load test files from a path inside it. Same
  # filesystem as the repo (usually), so the node_modules clone stays cheap.
  local cache=${XDG_CACHE_HOME:-$HOME/.cache}/naptap-pre-push
  mkdir -p "$cache"
  tmp=$(mktemp -d "$cache/wt.XXXXXX")
  git worktree add --quiet --detach "$tmp/wt" "$sha"
  # Turbopack rejects a node_modules symlink that points outside the project,
  # so clone it instead. --reflink makes this ~1s on btrfs; elsewhere it copies.
  # Only when the commit has the same lockfile: otherwise the clone is missing
  # (or has extra) dependencies, so install from the commit's own lockfile.
  if [ -d "$root/node_modules" ] && git diff --quiet "$sha" -- pnpm-lock.yaml \
    && cp -a --reflink=auto "$root/node_modules" "$tmp/wt/node_modules" 2>/dev/null; then
    :
  else
    (cd "$tmp/wt" && pnpm install --frozen-lockfile --prefer-offline)
  fi
  (cd "$tmp/wt" && pnpm run check)
  cleanup
  tmp=""
}

for sha in "${shas[@]}"; do
  tree=$(git rev-parse "$sha^{tree}")
  if [ -e "$passed_dir/$tree" ]; then
    echo "pre-push: ${sha:0:7} already passed pnpm run check"
    continue
  fi
  if [ "$sha" = "$head" ] && [ "$clean" = true ]; then
    echo "pre-push: running pnpm run check on ${sha:0:7} (bypass in an emergency: git push --no-verify)"
    pnpm run check
  else
    echo "pre-push: ${sha:0:7} is not a clean HEAD here; running pnpm run check on it in a temporary worktree"
    check_elsewhere "$sha"
  fi
  touch "$passed_dir/$tree"
done
