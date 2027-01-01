"use client";

import { useId, useState } from "react";
import { dayPlan, tryNap, type DaySimulation } from "@/naptap/domain/day-plan.ts";
import type { ResolvedRoutine } from "@/naptap/domain/routine.ts";
import type { LogEntry, Locale } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { DayPlanCard } from "./day-plan-card.tsx";

/**
 * Plano de hoje: the day as the log has it, with what the parent is trying out on top (ADR 0013).
 * A nap running or still due opens its wheels, which never write the log; any other sleep in the log
 * opens its page. The sleep running now can be stopped here too.
 */
export function TodayPlan({
  entries,
  routine,
  simulation,
  now,
  locale,
  onSimulate,
  onEdit,
  onWake,
}: {
  entries: readonly LogEntry[];
  routine: ResolvedRoutine;
  simulation: DaySimulation | null;
  now: Date;
  locale: Locale;
  onSimulate: (change: (current: DaySimulation | null) => DaySimulation | null) => void;
  onEdit: (id: string) => void;
  /** Ends the sleep that is running, as its row in the log does. */
  onWake: () => void;
}) {
  const titleId = useId();
  // Repor closes the wheels too: what they still held was part of the trial.
  const [resets, setResets] = useState(0);
  const plan = dayPlan(entries, routine, now, simulation);
  if (plan.kind !== "plan") return null;
  const tried = plan.naps.some((nap) => nap.tried);
  return (
    <section className="naptap-account-group naptap-today-plan" aria-labelledby={titleId}>
      <div className="naptap-plan-head">
        <h2 id={titleId}>{t(locale, "plan.title")}</h2>
        {tried ? (
          <>
            <span className="naptap-badge">{t(locale, "plan.tried")}</span>
            <button
              type="button"
              className="naptap-plan-action"
              onClick={() => {
                onSimulate(() => null);
                setResets(resets + 1);
              }}
            >
              {t(locale, "plan.reset")}
            </button>
          </>
        ) : null}
      </div>
      <DayPlanCard
        key={resets}
        plan={plan}
        values={routine.values}
        now={now.getTime()}
        locale={locale}
        onEdit={onEdit}
        onWake={onWake}
        onTry={(index, edit) => onSimulate((current) => tryNap(current, index, edit, now))}
      />
    </section>
  );
}
