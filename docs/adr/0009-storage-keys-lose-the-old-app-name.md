---
status: accepted
date: 2026-11-06
---

# The saved keys and the old URL lose the old app name

**Decision.** The app is NapTap everywhere, including what it saves. The three `localStorage` keys and the two Web Lock names move from `naptap.daybook.*` to `naptap.log.v1`, `naptap.backup.v1`, `naptap.inbox.v1`, `naptap.backup` and `naptap.inbox`. `/daybook` stops redirecting and is a 404, like `/legacy`. ADRs keep the old name where they were written with it.

## Context

The code called the app Daybook until November 2026. The storage keys kept that name so no phone would lose its log, and the redirect kept old bookmarks working. Both left the old name in a place a reader meets first when they look at the data.

## How a phone keeps its log

`moveLegacyKeys` (`src/naptap/storage/legacy-keys.ts`) runs once, at the first read of the log on a page, before the cloud copy and the inbox read their own keys. For each old key it copies the value to the new key when that is empty, and removes the old one only when the new key then holds exactly the same text (the cases are below). It is the only file that spells the old names; a guard (`src/guards/shape.test.ts`) refuses them anywhere else in the source.

- **A new key that is already there wins, and is never overwritten.** A tab that was open before the update and still writes to the old key cannot undo what the phone has saved since. The app reads only the new key, so that tab's later edits are not in the log. Because the two texts then differ, the old key is left in place, not deleted: nothing in the migration can tell which of the two is the good one, and an orphaned key loses nothing.
- **The old key goes only when the new key holds exactly its text.** That is the state right after a copy, or after a removal that failed last time. A full or refusing storage leaves the log under the old name, and the next load tries again.
- **Two tabs migrating together** read the same old text and write the same new text. A save in the other tab between the two is the only way to lose a write, and the second tab checks the new key is empty before it writes.
- **Locks.** The lock names are not data; a tab that still holds the old name and one that holds the new one do not exclude each other until the old one reloads. That window is a tab left open across the update.

The migration can be deleted when no phone is expected to hold an old key. Nothing in the app depends on it staying.

## Consequences

- **`/daybook` is a 404.** An old bookmark to it no longer reaches the app. `/sky` still redirects.
- **Docs.** README, AGENTS.md, the glossary and PRODUCT.md say the new names. ADRs 0001 to 0008 still say "Daybook log" and the old key names: they record what was decided then.
- **The e2e smoke test** seeds a log under the old key and expects it, in the new key, after a reload.
