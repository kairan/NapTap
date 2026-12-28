"use client";

import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { dayPlan, tryNap, type DaySimulation } from "@/naptap/domain/day-plan.ts";
import type { ResolvedRoutine } from "@/naptap/domain/routine.ts";
import type { LogEntry, Locale } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { DayPlanCard } from "./day-plan-card.tsx";

/** The wheels stay out of Hoje's first download; the shell fetches them once the browser is idle. */
export const loadNapEditor = () => import("./nap-editor.tsx").then((m) => m.NapEditor);
// next/dynamic waits inside a boundary of its own only when it is given something to show meanwhile.
// Without one the first tap would hide the whole app until the wheels arrive.
const NapEditor = dynamic(loadNapEditor, { loading: () => null });

/**
 * Plano de hoje: the day as the log has it, with what the parent is trying out on top (ADR 0013).
 * A sleep already logged opens its page; a nap still due opens its wheels, which never write the log.
 */
export function TodayPlan({
  entries,
  routine,
  simulation,
  now,
  locale,
  onSimulate,
  onEdit,
}: {
  entries: readonly LogEntry[];
  routine: ResolvedRoutine;
  simulation: DaySimulation | null;
  now: Date;
  locale: Locale;
  onSimulate: (change: (current: DaySimulation | null) => DaySimulation | null) => void;
  onEdit: (id: string) => void;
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
        editor={({ nap, index, id, ref }) => (
          <NapEditor
            ref={ref}
            id={id}
            nap={nap}
            now={now.getTime()}
            locale={locale}
            onTry={(edit) => onSimulate((current) => tryNap(current, index, edit, now))}
          />
        )}
      />
    </section>
  );
}
