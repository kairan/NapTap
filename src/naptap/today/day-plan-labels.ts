import { fill, t } from "@/naptap/i18n.ts";
import type { NapEditProblem } from "@/naptap/domain/day-plan.ts";
import { formatRoutineMinutes, type Span } from "@/naptap/domain/routine.ts";
import { formatClock } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";

export const clockText = (ms: number) => formatClock(new Date(ms));
/** "1h15", as the figures under the plan write a length. */
export const lengthText = (ms: number) => formatRoutineMinutes(Math.round(ms / 60_000));

/** What is left before the most nap time for the age, or how far past it the naps go. */
export function napLeftText(napMs: number, napTotal: Span | null, locale: Locale): string | null {
  if (napTotal === null) return null;
  const leftMs = napTotal.max * 60_000 - napMs;
  if (Math.round(leftMs / 60_000) === 0) return null;
  return leftMs > 0
    ? fill(t(locale, "plan.napLeft"), { time: lengthText(leftMs) })
    : fill(t(locale, "plan.napOver"), { time: lengthText(-leftMs) });
}

/** Why the plan did not take a nap's figures. `wokeMs` is when the baby wakes before that nap. */
export function napProblemText(problem: NapEditProblem, wokeMs: number, locale: Locale): string {
  return fill(t(locale, `plan.problem.${problem}`), { time: clockText(wokeMs) });
}
