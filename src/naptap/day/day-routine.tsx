"use client";

import { Sun } from "lucide-react";
import { useLayoutEffect, type ReactNode } from "react";
import type { RoutineStep } from "@/naptap/domain/day-routine.ts";
import { formatRoutineMinutes } from "@/naptap/domain/routine.ts";
import { formatClock } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph.tsx";
import { useSideScroll } from "@/naptap/ui/use-side-scroll.ts";

// Cut to the minute, not rounded, so a nap reads the same here as on its block in the track below.
const lengthText = (ms: number) => formatRoutineMinutes(Math.floor(ms / 60_000));

function Glyph({ step }: { step: RoutineStep }) {
  if (step.kind === "wake") return <Sun aria-hidden="true" />;
  if (step.kind === "now") return <i className="naptap-day-routine-now" aria-hidden="true" />;
  return <ActivityGlyph kind="sleep" sleep={{ kind: step.kind, running: step.running }} size="row" />;
}

const napNumber = (steps: readonly RoutineStep[], index: number) =>
  steps.slice(0, index + 1).filter((step) => step.kind === "nap").length;

function stepName(step: RoutineStep, nap: number, locale: Locale): string {
  if (step.kind === "wake") return t(locale, "plan.wake");
  if (step.kind === "now") return t(locale, "plan.now");
  return step.kind === "nap" ? fill(t(locale, "plan.nap"), { n: String(nap) }) : t(locale, "journal.night");
}

function Step({
  step,
  nap,
  locale,
  onEdit,
}: {
  step: RoutineStep;
  /** Which nap of the day this is, from 1. */
  nap: number;
  locale: Locale;
  onEdit: (id: string) => void;
}) {
  const body: ReactNode = (
    <>
      <b>{formatClock(new Date(step.startMs))}</b>
      <span className="naptap-day-routine-glyph">
        <Glyph step={step} />
      </span>
      <span>{stepName(step, nap, locale)}</span>
      {step.kind === "nap" || step.kind === "night" ? (
        <>
          {step.running ? <span className="sr-only">{t(locale, "timer.inProgress")}</span> : null}
          <b>{lengthText(step.sleepMs)}</b>
        </>
      ) : null}
    </>
  );
  return (
    <li data-step={step.kind}>
      {step.kind === "now" ? (
        <span className="naptap-day-routine-step">{body}</span>
      ) : (
        <button type="button" className="naptap-day-routine-step" onClick={() => onEdit(step.entryId)}>
          {body}
          <span className="sr-only">{t(locale, "plan.edit")}</span>
        </button>
      )}
      {step.awakeMs === null ? null : (
        <span className="naptap-day-routine-awake">
          <span aria-hidden="true">{lengthText(step.awakeMs)}</span>
          <span className="sr-only">{fill(t(locale, "plan.awake"), { time: lengthText(step.awakeMs) })}</span>
        </span>
      )}
    </li>
  );
}

/**
 * How the day shown went, as a path across Dia: Plano de hoje's path on its side, so the track under
 * it keeps the height. A step opens its entry. A day with no sleep to tell draws nothing.
 */
export function DayRoutine({
  steps,
  locale,
  onEdit,
}: {
  steps: readonly RoutineStep[];
  locale: Locale;
  onEdit: (id: string) => void;
}) {
  const rowRef = useSideScroll(steps.length);
  const last = steps.at(-1);
  const goesOn = last !== undefined && (last.kind === "now" || ("running" in last && last.running));
  // More naps than fit: a day still going opens on now, any other on its wake-up.
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (row && goesOn) row.scrollLeft = row.scrollWidth;
  }, [rowRef, goesOn, steps.length]);
  if (steps.length === 0) return null;
  return (
    <section className="naptap-day-routine" aria-label={t(locale, "day.routine")}>
      <div className="naptap-day-routine-row" ref={rowRef}>
        <ol className="naptap-tabular">
          {steps.map((step, index) => (
            <Step key={index} step={step} nap={napNumber(steps, index)} locale={locale} onEdit={onEdit} />
          ))}
        </ol>
      </div>
    </section>
  );
}
