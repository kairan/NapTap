---
status: accepted
date: 2026-11-06
---

# The saved keys and the old URL lose the old app name

**Decision.** The app is NapTap everywhere, including what it saves. The three `localStorage` keys and the two Web Lock names move from `naptap.daybook.*` to `naptap.log.v1`, `naptap.backup.v1`, `naptap.inbox.v1`, `naptap.backup` and `naptap.inbox`. `/daybook` stops redirecting and is a 404, like `/legacy`. ADRs keep the old name where they were written with it.

## Context

The code called the app Daybook until November 2026. The storage keys kept that name so no phone would lose its log, and the redirect kept old bookmarks working. Both left the old name in a place a reader meets first when they look at the data.

## How a phone keeps its log

`moveLegacyKeys` (`src/naptap/storage/legacy-keys.ts`) runs once, at the first read of the log on a page, before the cloud copy and the inbox read their own keys. For each old key it copies the value to the new key and removes the old one. It is the only file that spells the old names; a guard (`src/guards/shape.test.ts`) refuses them anywhere else in the source.

- **A new key that is already there wins.** A tab that was open before the update and still writes to the old key cannot overwrite what the phone has saved since. Its last edits after the update are dropped when the old key is removed; the cost of this is one tab, once.
- **The old key goes only once the new one holds a value.** A full or refusing storage leaves the log under the old name, and the next load tries again.
- **Two tabs migrating together** read the same old text and write the same new text. A save in the other tab between the two is the only way to lose a write, and the second tab checks the new key is empty before it writes.
- **Locks.** The lock names are not data; a tab that still holds the old name and one that holds the new one do not exclude each other until the old one reloads. That window is a tab left open across the update.

The migration can be deleted when no phone is expected to hold an old key. Nothing in the app depends on it staying.

## Consequences

- **`/daybook` is a 404.** An old bookmark to it no longer reaches the app. `/sky` still redirects.
- **Docs.** README, AGENTS.md, the glossary and PRODUCT.md say the new names. ADRs 0001 to 0008 still say "Daybook log" and the old key names: they record what was decided then.
- **The e2e smoke test** seeds a log under the old key and expects it, in the new key, after a reload.
