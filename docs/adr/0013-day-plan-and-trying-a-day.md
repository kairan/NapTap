---
status: accepted
date: 2026-12-26
---

# Rotina plans today with hours, and the parent can try a day without logging it

**Decision.** Rotina opens with **Plano de hoje**: today's naps, the night's hour, and what they add up to. `dayPlan` (`src/naptap/domain/day-plan.ts`) works it out from the hour the baby woke, the sleeps logged and the figures for the age. The parent can change the start and the length of a nap still due to see how the day would go. The shell holds that trial in memory; it is never part of the log.

## Context

The parent kept this plan in a spreadsheet: the wake-up hour, each nap's start and end, the night's hour, and the totals for naps, night and day. ADR 0010 left a bedtime prediction out and held to "no single minute, no countdown". The parent asked to see clearly at what time the night will be.

## Consequences

- **A planned hour is allowed here, and for the night on Hoje.** It comes in steps of five minutes. What is planned is drawn dashed. Since 27 December 2026 a wake window is one length (ADR 0010), so the night's hour has no range beside it and the next sleep on Hoje and Dia is an hour too, said as "around".
- **Hoje shows the same plan** (27 December 2026), under the circles so that they keep their place while the plan grows and shrinks. It is only read there: **Simular** opens Rotina. It takes the place of **Soneca total**, **Entrada sono noturno** and the next-sleep line, which said the same figures again. The two cards come back when there is no plan (in the night, with no night logged, with no birth date), and the line where the plan does not say the same: once the window has gone by, and from 13 months, when it plans no naps. The plan's nap total counts the naps still due, so Hoje no longer gives the total so far or the coral under the minimum while a plan shows.
- **Entrada sono noturno on Hoje is the plan's night** (changed 27 December 2026). It was a wake window after the last nap logged, as if no other were due: at 14:12, with one nap done, it said the night's window had ended at 13:45 while Rotina still planned a nap. Now the hour is only ever the plan's. Without a plan the card has no hour: it says **Já começou** in the night, and with no night logged it asks for one, as Rotina does, where it used to count from the nap alone.
- **The log wins.** A logged nap is shown as it was and the rest is counted on from it. A planned sleep whose hour has gone by moves on with the clock.
- **How it counts.** The first time awake is **Primeira janela**, and the others **Outras janelas** (ADR 0010). A nap lasts the middle of the nap time divided by the nap count. The count is the one in the age's range that leaves a night closest to the reference.
- **The count gives way to the night.** A nap whose hour has gone by is dropped when bed without it gives a night nearer the reference, and so is one that would begin with no more left until the wake-up hour than the age sleeps at night. Up to the most naps for the age, one more is planned when the night would run past the longest for the age; past that count, only when it would run more than 90 minutes past it. There are never more than ten, the most a routine can hold. A nap the parent gave a start still ahead always stays.
- **With no naps in the reference** (from 13 months), the night opens at the middle night sleep before tomorrow's wake-up hour, and has no window. A nap logged all the same does not move it: one wake window after a morning nap is the middle of the day.
- **The night is planned to end at today's wake-up hour**, as in the spreadsheet, so its total is a plan too until the baby wakes. Time awake logged since it began is left out. The hour a clock change adds to it does not add a nap.
- **A trial is not data.** It is not saved, not in the cloud copy, and neither Hoje nor the reminders read it. It is gone when the app is reloaded or the day changes, and a nap that gets logged takes the place of the one tried.
- **No hour of the evening makes a sleep the night.** A sleep with no kind was a nap from 07:00 to 18:59, so a night at 17:43 counted as one more nap, and a late third nap at 19:10 as the night. Now a sleep is a nap while the day still has one, up to the most for the age. It is the night from a little before the window after the last nap ends (as early as the reference's two windows for the age are apart, 45 minutes at 8 months, whatever the parent's own **Primeira janela**), or once no more is left until the wake-up hour than the age sleeps at night, and when it goes on with a night already begun (`newSleepKind`).
- **Every new sleep stores its kind**: from **Dormir agora**, **Iniciar**, **Guardar** and the assistant. The parent can still change it. Sleeps logged before this keep the start-hour rule, so past days keep their totals. The hour is asked for a new sleep only before 07:00 when the baby has not been up for a wake window, with no birth date, or with no night logged to count the day from. The rows of one assistant POST land by when they happened, because each one's kind is read from the sleeps before it.
- **No suggestion to put the night off** (removed 27 December 2026). It offered 15 minutes at a time inside the window, and the planned hour is now the end of it.
- **Last night is the sleep that began yesterday and ended this morning**, whatever its kind, so nights logged before this rule still give the plan its wake-up hour. One that ended before 05:00 is a waking in the night, until 07:00 comes with no later sleep logged. While the baby is still in the night's sleep there is no plan.
