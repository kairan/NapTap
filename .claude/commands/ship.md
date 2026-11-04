---
allowed-tools: Bash(git:*), Bash(gh:*), Bash(npm run check), Bash(npm install), Read, Edit, Grep, Glob, Skill, mcp__t3-code__link_pull_request, mcp__t3-code__list_thread_pull_requests, mcp__t3-code__watch_pull_request, mcp__t3-code__unwatch_pull_request
description: Take the current changes from the working tree to a reviewed, green PR (stops before merge)
argument-hint: "[short branch name]"
---

Ship the current changes. Do each step without asking, and stop only where this file says to.

1. **Branch.** If on `main`, create a branch from the change (use `$ARGUMENTS` if given, otherwise a short kebab-case name). If already on a feature branch, keep it. Never commit to `main`.
2. **Commit.** Stage only files that belong to this change. Skip untracked tooling folders (`.humanlayer/`, `.claude/commands/`) unless they are the change. Write the message in the repo's style (`git log --oneline -5`), and end it with the attribution line from the session reminder.
3. **Push.** `git push -u origin <branch>`. The husky pre-push hook runs `npm run check`. Never use `--no-verify`. If it fails, fix the cause and push again. If `node_modules` is missing something, run `npm install` once.
4. **PR.** If the branch has no PR, create one against `main` with the `visual-pr` skill's description template. End the body with the PR attribution line from the session reminder. For a UI change, look at the running app first (`AGENTS.md` asks for it), and say in the description whether a screenshot is attached. `gh` cannot upload images.
5. **Link.** `link_pull_request` with the PR URL. CI does not run on pull requests. The `agent-review` label is added by `.github/workflows/agent-review-label.yml` when the PR is opened ready or marked ready, so do not add it by hand.
6. **Wait.** Call `watch_pull_request` and end the turn. Do not poll.
7. **When woken** by a finished check, a review or a comment:
   - Read the checks, the reviews and the inline comments (`gh pr view <n> --json reviews,comments,statusCheckRollup`, `gh api repos/{owner}/{repo}/pulls/<n>/comments`).
   - Fix every real issue. Reply on the thread with the commit that fixes it, and say why for any finding you skip. Ask of each fix what `AGENTS.md` asks under "Review fixes become rules". Push, then `watch_pull_request` again.
   - Treat a failed check (Vercel, the review) as a bug to fix, not to report.
   - The review starts when the label workflow adds `agent-review`. If the review has not posted yet, call `watch_pull_request` again and wait for it. If the PR has no label and the label workflow has not run (`gh run list --workflow "Agent review label"`), say so to the user instead of waiting.
8. **Done** when the checks that exist pass, the review has posted, and no comment is left unaddressed. CI does not run on the PR; `scripts/merge-pr.sh` runs the full gate when the user merges. Call `unwatch_pull_request`, then report the PR URL, what the review found, what you fixed, and anything you left. **Do not merge.** Tell the user to check out the PR head (`gh pr checkout <n>`) and run `scripts/merge-pr.sh <n>`, which runs the gate.

Stop and ask only for a decision that is the user's: a finding that contradicts the PR's purpose, a fix that changes behavior beyond the PR, or a change to the gates.
