---
status: accepted
date: 2026-11-06
---

# The baby's name and birth date stay on the phone

**Decision.** The cloud copy no longer holds the **baby profile**. The snapshot is the event types and the entries (`version: 1`, without a `baby` key), its hash covers those two, and a restore leaves the phone's own name and birth date as they are. The server stores what `snapshotJson` writes, so a body that still carries a `baby` (a tab opened before this change, or a copy made earlier) is stored without it.

## Context

ADR 0001 (section 3) put the baby profile in the snapshot next to the types and entries. The name and the birth date identify the child; nothing in a restore needs them to be on a server. A parent on a new phone types them again in a few seconds, and the age line and the wake-window hint follow.

## Consequences

- **A restore does not bring the name back.** On a new phone the header shows no name and Início offers **Definir nascimento** until the parent sets them. That is the cost of this decision, and the reason the restore screen needs no extra words: the baby is a device setting, like the language and the sky.
- **Editing the baby is not a change to copy.** The hash ignores it, so Conta does not show "Changes waiting" for a new name.
- **A phone with only a name is empty.** `phoneHasLog` is entries or event types, so such a phone is offered a restore and is not asked to choose. **Start empty** keeps the baby, as it keeps the language and the sky.
- **Copies made before this change keep the name until the phone uploads again.** The hash of every linked phone changes with the snapshot, so each one uploads on its next open, and the upload replaces the stored body. An account whose phone never opens again keeps its old body until the account is deleted. Nothing rewrites stored bodies in place: the server hash is the phone's, and recomputing it in SQL would put the two out of step.
- **A second phone linking before the first has uploaded sees a copy with an old hash**, so it is asked to choose instead of linking silently. It resolves itself once the first phone has uploaded.
- **A stale tab is refused once.** A tab open across the deploy sends a hash that includes the baby and gets a 400; reloading fixes it.
- **The privacy note says it** and carries a new `CONSENT_VERSION` (6 November 2026). Accounts that already agreed keep working: the server asks for any agreement, and the version only gates a new sign-in.
- **What the parent writes is theirs.** A name typed into a note, a medicine or the name of an event type still goes with the entry. The note says so.

## Not decided here

Whether to rewrite stored bodies (a one-off script) for accounts that never come back. With one operator and a daily-use phone it has not been worth the risk of a hash mismatch; revisit if the cloud copy gets more accounts.
