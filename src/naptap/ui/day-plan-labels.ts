import { fill, t } from "@/naptap/i18n.ts";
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
