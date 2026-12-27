---
status: accepted
date: 2026-12-26
---

# Rotina plans today with hours, and the parent can try a day without logging it

**Decision.** Rotina opens with **Plano de hoje**: today's naps, the night's hour, and what they add up to. `dayPlan` (`src/naptap/domain/day-plan.ts`) works it out from the hour the baby woke, the sleeps logged and the figures for the age. The parent can change the start and the length of a nap still due to see how the day would go. The shell holds that trial in memory; it is never part of the log.

## Context

The parent kept this plan in a spreadsheet: the wake-up hour, each nap's start and end, the night's hour, and the totals for naps, night and day. ADR 0010 left a bedtime prediction out and held to "no single minute, no countdown". The parent asked to see clearly at what time the night will be.

## Consequences

- **A planned hour is allowed here, and for the night on Hoje.** It comes in steps of five minutes, and the night's hour has its window beside it. Rotina draws what is planned dashed; Hoje says **Previsão**. The next sleep on Hoje and Dia keeps its window and no hour.
- **Entrada sono noturno on Hoje is the plan's night** (changed 27 December 2026). It was a wake window after the last nap logged, as if no other were due: at 14:12, with one nap done, it said the night's window had ended at 13:45 while Rotina still planned a nap. `bedtime` now reads `dayPlan`, and the card shows its hour over **Previsão** and its window. With no night logged it asks for one, as Rotina does, where it used to count from the nap alone.
- **The log wins.** A logged nap is shown as it was and the rest is counted on from it. A planned sleep whose hour has gone by moves on with the clock.
- **How it counts.** The first time awake is the shortest for the age, and the others the middle of the range. A nap lasts the middle of the nap time divided by the nap count. The count is the one in the age's range that leaves a night closest to the reference.
- **The count gives way to the night.** A nap whose hour has gone by is dropped when bed without it gives a night nearer the reference, and so is one that would begin with no more left until the wake-up hour than the age sleeps at night. Up to the most naps for the age, one more is planned when the night would run past the longest for the age; past that count, only when it would run more than 90 minutes past it. There are never more than ten, the most a routine can hold. A nap the parent gave a start still ahead always stays.
- **With no naps in the reference** (from 13 months), the night opens at the middle night sleep before tomorrow's wake-up hour, and has no window. A nap logged all the same does not move it: one wake window after a morning nap is the middle of the day.
- **The night is planned to end at today's wake-up hour**, as in the spreadsheet, so its total is a plan too until the baby wakes. Time awake logged since it began is left out. The hour a clock change adds to it does not add a nap.
- **A trial is not data.** It is not saved, not in the cloud copy, and neither Hoje nor the reminders read it. It is gone when the app is reloaded or the day changes, and a nap that gets logged takes the place of the one tried.
- **No hour of the evening makes a sleep the night.** A sleep with no kind was a nap from 07:00 to 18:59, so a night at 17:43 counted as one more nap, and a late third nap at 19:10 as the night. Now a sleep is a nap while the day still has one, up to the most for the age. It is the night once the window after the last nap opens, or once no more is left until the wake-up hour than the age sleeps at night, and when it goes on with a night already begun (`newSleepKind`).
- **Every new sleep stores its kind**: from **Dormir agora**, **Iniciar**, **Guardar** and the assistant. The parent can still change it. Sleeps logged before this keep the start-hour rule, so past days keep their totals. The hour is asked for a new sleep only before 07:00 when the baby has not been up for a wake window, with no birth date, or with no night logged to count the day from. The rows of one assistant POST land by when they happened, because each one's kind is read from the sleeps before it.
- **Putting the night off is a suggestion.** With the naps done, the plan says the night can wait 15 minutes at a time inside its window. The app does not move the night or its window for it: when to put the baby to bed is the parent's to decide.
- **Last night is the sleep that began yesterday and ended this morning**, whatever its kind, so nights logged before this rule still give the plan its wake-up hour. One that ended before 05:00 is a waking in the night, until 07:00 comes with no later sleep logged. While the baby is still in the night's sleep there is no plan.
