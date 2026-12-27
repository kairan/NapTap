"use client";

import { useState } from "react";
import { dayPlan, tryNap, type DaySimulation } from "@/naptap/domain/day-plan.ts";
import type { ResolvedRoutine } from "@/naptap/domain/routine.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { t } from "@/naptap/i18n.ts";
import { DayPlanCard } from "@/naptap/ui/day-plan-card.tsx";
import { NapEditor } from "./nap-editor.tsx";

/** Plano de hoje: the day's plan, or what is missing to draw one. */
export function DayPlanSection({
  routine,
  simulation,
  onSimulate,
}: {
  routine: ResolvedRoutine;
  simulation: DaySimulation | null;
  onSimulate: (change: (current: DaySimulation | null) => DaySimulation | null) => void;
}) {
  const { store, now } = useLog();
  const locale = store.locale;
  // Repor closes the wheels too: what they still held was part of the trial.
  const [resets, setResets] = useState(0);
  const plan = dayPlan(store.entries, routine, new Date(now), simulation);
  const tried = plan.kind === "plan" && plan.naps.some((nap) => nap.tried);
  return (
    <section className="naptap-account-group" aria-labelledby="routine-plan">
      <div className="naptap-plan-head">
        <h2 id="routine-plan">{t(locale, "plan.title")}</h2>
        {tried ? (
          <>
            <span className="naptap-routine-badge">{t(locale, "plan.tried")}</span>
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
      {plan.kind === "plan" ? (
        <DayPlanCard
          key={resets}
          plan={plan}
          values={routine.values}
          now={now}
          locale={locale}
          editor={(nap, index, id) => (
            <NapEditor
              id={id}
              nap={nap}
              now={now}
              locale={locale}
              onTry={(edit) => onSimulate((current) => tryNap(current, index, edit, new Date(now)))}
            />
          )}
        />
      ) : (
        <p className="naptap-glass naptap-routine-missing">{t(locale, "plan.noWake")}</p>
      )}
    </section>
  );
}
