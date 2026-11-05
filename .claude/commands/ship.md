---
allowed-tools: Bash(git:*), Bash(gh:*), Bash(pnpm run check), Bash(pnpm install), Read, Edit, Grep, Glob, Skill, mcp__t3-code__link_pull_request, mcp__t3-code__list_thread_pull_requests, mcp__t3-code__watch_pull_request, mcp__t3-code__unwatch_pull_request, mcp__t3-code__orchestrator_capabilities, mcp__t3-code__delegate_task, mcp__t3-code__task_cancel
description: Take the current changes from the working tree to a reviewed, green PR (stops before merge)
argument-hint: "[short branch name]"
---

Ship the current changes. Do each step without asking, and stop only where this file says to.

1. **Branch.** If on `main`, create a branch from the change (use `$ARGUMENTS` if given, otherwise a short kebab-case name). If already on a feature branch, keep it. Never commit to `main`.
2. **Commit.** Stage only files that belong to this change. Skip untracked tooling folders (`.humanlayer/`, `.claude/commands/`) unless they are the change. Write the message in the repo's style (`git log --oneline -5`), and end it with the attribution line from the session reminder.
3. **Push.** `git push -u origin <branch>`. The husky pre-push hook runs `pnpm run check`. Never use `--no-verify`. If it fails, fix the cause and push again. If `node_modules` is missing something, run `pnpm install` once.
4. **PR.** If the branch has no PR, create one against `main` with the `visual-pr` skill's description template. End the body with the PR attribution line from the session reminder. For a UI change, look at the running app first (`AGENTS.md` asks for it), and say in the description whether a screenshot is attached. `gh` cannot upload images.
5. **Link.** `link_pull_request` with the PR URL. CI does not run on pull requests.
   - **Preview link.** Vercel builds every PR and its bot comment carries the branch's preview URL, which stays the same across pushes. Read it with `gh pr view <n> --json comments --jq '[.comments[] | select(.author.login == "vercel") | .body | scan("https://naptap-git-[a-z0-9-]+\\.vercel\\.app")][0]'` (do not build it from the branch name: Vercel shortens long ones). If the query prints nothing, the comment has not landed: stop here and do it when step 8 wakes you. If the current body (`gh pr view <n> --json body -q .body`) already opens with `**Preview:** <url>`, leave it. Otherwise write a file with `**Preview:** <url> (behind Vercel login)`, a blank line, then the current body unchanged, and set it with `gh pr edit <n> --body-file <file>`: `--body` replaces the whole description, so never pass the preview line alone. You cannot load the preview yourself (Vercel Authentication), so do not try to verify a change through it.
6. **Review.** The review runs here, in a Cursor child on this checkout. Call `orchestrator_capabilities` once if this thread has not. Then `delegate_task` with `role: "review"`, `mode: "async"`, `target: { providerInstanceId: "cursor", model: "composer-2.5" }` and a task that says:
   - Review PR #<n> (branch `<branch>`, base `main`) by following `.claude/commands/pr-review.md`, with the PR number as its target. Also check the diff against the "Review rules" in `AGENTS.md`.
   - Do not edit, commit, push or comment. Only read and run read-only commands.
   - Answer with the findings, most severe first. Each one gets a severity, `file:line`, a one-sentence defect, and a concrete failure scenario. Answer "No findings." when there are none.

   If the provider or model is unavailable, say so to the user and stop. Do not switch to another reviewer. Then call `watch_pull_request` and end the turn. Follow the child's `next`; do not poll it. Two things wake this thread: the child finishing (step 7) and the PR changing (step 8).
7. **When the review returns:**
   - Check each finding against the code. Fix every real one, and say why for any you skip. Ask of each fix what `AGENTS.md` asks under "Review fixes become rules". Commit and push.
   - Post one PR comment (`gh pr comment <n>`) that lists the findings, each with the commit that fixed it or the reason it was skipped.
   - If the body still has no preview line, add it (step 5) before you judge step 9.
   - If you fixed anything, start a re-review: a new `delegate_task` with the same target as step 6 (never send it to the old child). It is narrower than the first round, so it takes minutes instead of the full pass. Its task says:
     - Review only what changed since the last review: `git diff <last-reviewed-sha>..HEAD`, plus the enclosing functions of those hunks. Do not run the full `.claude/commands/pr-review.md` pass.
     - Check that each listed finding is fixed (give it the findings and your fixing commits), look for new bugs in that diff, and check it against the "Review rules" in `AGENTS.md`.
     - Same limits and answer format as step 6.

     After three rounds that still find real issues, stop and report to the user.
8. **When woken by the PR** (a check or a comment): read the checks and comments (`gh pr view <n> --json comments,statusCheckRollup`, `gh api repos/{owner}/{repo}/pulls/<n>/comments`). Treat a failed check (Vercel) as a bug to fix, not to report. If the body still has no preview line, add it (step 5). Answer each human comment on its thread with the fixing commit or the reason you left it.
9. **Done** when the checks that exist pass, the body opens with the preview link, the last local review found nothing real, and no comment is left unaddressed. CI does not run on the PR; `scripts/merge-pr.sh` runs the full gate when the user merges. Call `unwatch_pull_request`, then report the PR URL, what the review found, what you fixed, and anything you left. **Do not merge.** Tell the user to check out the PR head (`gh pr checkout <n>`) and run `scripts/merge-pr.sh <n>`, which runs the gate.

Stop and ask only for a decision that is the user's: a finding that contradicts the PR's purpose, a fix that changes behavior beyond the PR, or a change to the gates.
