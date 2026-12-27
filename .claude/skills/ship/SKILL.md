---
name: ship
description: Take the current changes to an open pull request, with review rounds by another model before it opens. Use when the user types /ship, or asks for code review rounds with a named model (neon, opus, grok, …), with or without "then open the PR". Never merges.
argument-hint: "[review] [neon | opus | sonnet | grok | composer | any model] [number of rounds]"
---

Ship the current changes. Do each step without asking; stop only where this file says to.

## What the user asked for

Read the arguments, or the sentence that asked for this, in any language and order:

- **Reviewer.** Default: Neon. Any other model can be asked for, for every round or for one ("no round 3 use o grok").
- **Rounds.** Default: at most 3. A number changes the maximum. "At least N" means N rounds even when one finds nothing.
- **`review`**, or a request for a review that does not mention a PR: do steps 2 to 4 and the report, on the tree as it is. Fix what is real, but do not commit, push or open a PR.

| Name | `providerInstanceId` | `model` | `options` |
|---|---|---|---|
| neon, gemini neon | `antigravity` | `gemini-4-neon` | `thought_level: high` |
| opus | `claude-teams` | `claude-opus-5-6` | `effort: high` |
| sonnet | `claude-teams` | `claude-sonnet-5-6` | `effort: high` |
| grok | `cursor` | `grok-4.7` | `reasoning_effort: high` |
| composer | `cursor` | `composer-2.5` | none |

A version, effort or "fast" the user names wins over the table. For a model that is not here, or one the provider refuses, look it up with `orchestrator_capabilities` and `search`. If the asked model cannot run, say so and ask which one to use: never switch reviewer on your own.

"Neon" is the reviewer here. The database is also called Neon; the sentence tells them apart.

## Steps

1. **Branch and commit.** `git fetch origin`. On `main` or a detached HEAD, create a short kebab-case branch; on a feature branch, keep it. Stage only the files of this change, and commit with a message in the repo's style (`git log --oneline -5`). Then, if `origin/main` moved, bring it in: rebase what was never pushed, merge otherwise. Changes that are not part of this one stay in the tree: name them to the user, and if they stop the rebase or merge, ask.
2. **Gates.** Run `pnpm run check`, plus the e2e and Postgres runs `AGENTS.md` asks for on what this change touches. For a UI change, take and look at the screenshots `AGENTS.md` asks for.
3. **Review round.** Call `orchestrator_capabilities` once if this thread has not, then `delegate_task` with `role: "review"`, `mode: "async"` and the target from the table. Every round is a new task, never a message to the last reviewer. Its title names the round and the change. The task says:
   - The absolute path of the checkout to review (the child may start in another one), what the user asked for, in their words, and how to see the change: `git diff --merge-base origin/main HEAD`, naming any other files left in the tree as not part of it. In `review` mode nothing is committed, so it is `git diff --merge-base origin/main` plus the untracked files (`git ls-files --others --exclude-standard`).
   - Look for bugs first, then broken rules: `AGENTS.md`, above all its "Review rules", and the ADR the change touches. Check that each new test fails without its fix.
   - Only read and run checks. Do not edit, commit, push or comment. Run vitest through `pnpm run test:safe <files>`.
   - Answer with the findings, most severe first: severity, `file:line`, the defect in one sentence, and the input or state that triggers it. Say "No findings." when there are none.
   - From round 2: the earlier findings, what was done about each and why any was refused, and to start with the fixes, which nobody has reviewed. A refused finding comes back only with new evidence.

   Do not put your own opinion of the code in the task. Leave the files alone while the review runs: the reviewer reads this checkout. Tell the user which round started and with which model, follow the child's `next`, and do not poll.
4. **When it returns,** check each finding against the code. Fix the real ones, with a test that fails without the fix, and ask of each what `AGENTS.md` asks at the end of "Review rules" (can a test or a lint see it?). Refuse the rest with a reason. If you changed anything, run the gates again and commit (not in `review` mode). Then take the first that fits:
   - the user asked for at least N rounds and fewer have run: back to step 3;
   - nothing real was found, or the maximum was reached: the rounds are over. If the last one led to fixes, say in the report that nobody reviewed them. Go to step 5, or to step 6 in `review` mode;
   - otherwise: back to step 3.
5. **Push and open the PR.** The pre-push hook runs the check. If the branch already has an open PR, push and bring its description up to date instead. Otherwise create it against `main`:
   - The title and body are in English. The body follows `references/pr_description_template.md` of the `visual-pr` skill (`~/.agents/skills/visual-pr`, or `~/.claude/skills/visual-pr`). Read the file: the skill itself may not be loaded.
   - A UI change shows its before and after pictures: `gh pr create --body-file <file> --attach <image>`, with `![alt](./image.png)` in the body where each belongs. The repo is public: only sample or empty logs, never the user's own screenshots or data.
   - Say what was not checked.
   - Call `link_pull_request` with the URL.
6. **Report** in the user's language, briefly: the PR link, one line per round (model, what it found, what was fixed or refused), and what was left out or not checked. **Do not merge.** The user asks for that, and it goes through `scripts/merge-pr.sh <n>`.

## Stop and ask

Only for a finding that contradicts what the user asked for, a fix that changes behaviour beyond this change, a change to the gates, or a reviewer that cannot run.
