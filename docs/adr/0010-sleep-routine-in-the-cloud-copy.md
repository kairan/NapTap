---
status: accepted
date: 2026-11-09
---

# The sleep routine is a reference the parent adjusts, in the cloud copy, and Hoje names the next sleep

**Decision.** NapTap carries the parent's sleep routine reference by age (`ROUTINE_REFERENCE` in `src/naptap/domain/routine.ts`). The parent adjusts it per age on a new tab, **Rotina**. The changed figures are saved in the log under `routine`, a list of `{ fromMonth, <field>: { min, max } }` holding only the fields that differ from the reference. The day bar on Hoje and a new line, **Próximo sono por volta das 13:45**, read the wake window for the baby's age from it. The cloud copy holds the routine with the event types and the entries, as a `routine` key written only when the list is not empty.

## Context

The band on Hoje was the Legacy table's typical duration plus or minus 15 minutes, which `PRODUCT.md` called temporary "until the real ranges arrive". The parent's sheet has those ranges, and more: naps, night sleep, total sleep and the night feeding gap per age. No reference fits every baby, so the parent needs to change the figures for theirs, and Hoje should then plan with the changed figures.

`PRODUCT.md` held that guidance is "never a predicted clock time". The parent asked for the next nap to be predicted. The rule became "no single minute, no countdown", and the line named a window. Since 27 December 2026 it names one hour, always as "around" (below); there is still no countdown.

## Consequences

- **The wake window is two lengths, not a range** (changed 27 December 2026). It is **Janela de sono (tempo acordado)**: **Primeira janela**, from waking for the day to the first nap, and **Outras janelas**. The parent found the first is always the shorter, so the sheet's lowest figure is the first window and its highest is every other one. The next sleep and the plan take the length as it is, with no range around it. It is still saved as `wakeWindow: { min, max }`, first and others, so the logs and cloud copies of before keep their figures and their hash, and "lowest not above highest" now says the first window is not longer than the others. The sheet refuses a first window of zero, but a stored one, possible while it was the low end of a range, is read as it is. The other figures stay ranges.
- **Only differences are stored.** A figure set back to the reference removes itself, so "Ajustado" means what it says, and a later correction to the reference reaches every age the parent did not touch.
- **The saved routine is read like the rest of the log.** `parseRoutine` keeps known ages once and spans that fit the wheels (whole minutes, lowest not above highest, highest above zero, under 24 hours; naps 0 to 10), and drops the rest. The Rotina sheet refuses such a span with a message instead of saving it.
- **The cloud copy carries it**, because it is the parent's own work on the log, like an event type, and setting every age again on a new phone is not a few seconds. It is not the baby's identity, which stays on the phone (ADR 0008): the figures say how long a baby of an age sleeps, not who the baby is.
- **An empty routine writes no key.** `snapshotJson` adds `routine` only when the parent changed a figure, so every existing copy without one keeps its hash: no phone uploads again for this change, and a second phone does not see a hash it does not know. A tab opened before the deploy sends no `routine`, and its hash matches its own body, so it is not refused.
- **It is part of the log for linking.** `phoneHasLog` counts the routine, so a phone whose only data is changed figures is asked before a restore replaces them. A restore takes the copy's routine (none in the copy: back to the reference). **Start empty** clears it with the types and entries, since it clears what the copy holds and keeps what the copy never holds (language, sky, baby).
- **The choice screen names it.** The snapshot summary carries `adjustedAges`, so a side with changed figures reads "Sem registos · rotina ajustada em 1 idade" instead of looking empty. A server from before this change sends none, which reads as 0.
- **A tab still on the old code drops the figures when it saves.** Its parser does not know `routine`, so a save from a tab opened before the deploy writes the log without it, and the new tab follows that save (and the cloud copy gets it on the next upload). Code in this change cannot reach the old tab; reloading it ends the risk, and the parent sets the figures again. With one parent and one phone it was not worth a second storage key.
- **The privacy note says so**, with a new `CONSENT_VERSION` (9 November 2026). Accounts that already agreed keep working: the version only gates a new sign-in.
- **Ages the sheet does not split are one row.** 9–10, 10–11 and 12 months had the same figures and become 9–13 months, which also covers the month between 11 and 12 the sheet skips. From 13 months the sheet gives no naps, so those ages have none and cannot be given one.
- **Hoje's hint for a screen reader is unchanged**: it states durations, not clock times. The next-sleep line is plain text beside it.
- **The line never names a time already gone or a bare minute.** Past the window it says when the window ended (**A janela de sono terminou às 10:45**). Until then it reads **Próximo sono por volta das 15:00**.

## Not decided here

- Suggesting figures from the logged sleeps (the last week's real wake windows). The parent sets them by hand for now.
- The sheet's other columns: tummy time, starting solids, and the parent's notes on leaps and new behaviour. The notes fit the health note or a custom event type better than a reference.
- A bedtime prediction. The next sleep is the next sleep of any kind; the bedtime window is only in Rotina's notes.
