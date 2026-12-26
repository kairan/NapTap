"use client";

import { ChevronRight, Info } from "lucide-react";
import { useState, type RefObject } from "react";
import { fill, t } from "@/naptap/i18n.ts";
import {
  ageLabel,
  formatSpan,
  resolveAge,
  ROUTINE_FIELDS,
  ROUTINE_REFERENCE,
  routineFor,
  type ResolvedRoutine,
} from "@/naptap/domain/routine.ts";
import type { DaySimulation } from "@/naptap/domain/day-plan.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { DayPlanSection } from "./day-plan-section.tsx";
import { fieldLabel, ROUTINE_NOTES } from "./labels.ts";
import { RoutineAgeSheet } from "./routine-age-sheet.tsx";

function RoutineFigures({ routine, locale }: { routine: ResolvedRoutine; locale: Locale }) {
  return (
    <dl className="naptap-routine-figures">
      {ROUTINE_FIELDS.filter((field) => routine.values[field] !== null).map((field) => (
        <div key={field} className="naptap-edit-row">
          <dt className="naptap-edit-label">{fieldLabel(field, locale)}</dt>
          <dd className="naptap-edit-value naptap-tabular">
            {routine.adjusted.has(field) ? (
              <span className="naptap-routine-badge">{t(locale, "routine.adjusted")}</span>
            ) : null}
            {formatSpan(field, routine.values[field])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Rotina: the reference for each age, which the parent adjusts to their baby. Hoje's band and
 * next sleep read the figures for the baby's age today.
 */
export function RoutineScreen({
  onOpenBaby,
  container,
  simulation,
  onSimulate,
}: {
  onOpenBaby: () => void;
  /** The day the parent is trying out. The shell holds it, so a look at Hoje does not lose it. */
  simulation: DaySimulation | null;
  onSimulate: (change: (current: DaySimulation | null) => DaySimulation | null) => void;
  container: RefObject<HTMLElement | null>;
}) {
  const { store, now } = useLog();
  const locale = store.locale;
  const [editing, setEditing] = useState<number | null>(null);
  const current = routineFor(store.baby.birthDate, store.routine, new Date(now));

  return (
    <div className="naptap naptap-account" data-testid="routine">
      <h1 className="naptap-serif">{t(locale, "routine.title")}</h1>
      <p className="naptap-muted naptap-routine-intro">{t(locale, "routine.intro")}</p>
      {/* Said before any figure, so no range reads as a target the baby is failing. */}
      <p className="naptap-glass naptap-routine-disclaimer" role="note">
        <Info aria-hidden="true" />
        <span>{t(locale, "routine.disclaimer")}</span>
      </p>

      {current ? (
        <DayPlanSection routine={current} simulation={simulation} onSimulate={onSimulate} />
      ) : null}

      {current ? (
        <section className="naptap-account-group" aria-labelledby="routine-now">
          <h2 id="routine-now">
            {fill(t(locale, "routine.now"), { age: ageLabel(current.age, locale) })}
          </h2>
          <div className="naptap-glass naptap-edit-card">
            <RoutineFigures routine={current} locale={locale} />
          </div>
          <button
            type="button"
            className="naptap-button naptap-button-primary"
            onClick={() => setEditing(current.age.fromMonth)}
          >
            {t(locale, "routine.adjust")}
          </button>
        </section>
      ) : (
        <section className="naptap-account-group naptap-glass naptap-routine-missing">
          <p>{t(locale, "routine.needsBirthDate")}</p>
          <button type="button" className="naptap-button naptap-button-primary" onClick={onOpenBaby}>
            {t(locale, "age.setBirthDate")}
          </button>
        </section>
      )}

      <section className="naptap-account-group" aria-labelledby="routine-ages">
        <h2 id="routine-ages">{t(locale, "routine.allAges")}</h2>
        <ul className="naptap-glass naptap-routine-ages">
          {ROUTINE_REFERENCE.map((row) => {
            const resolved = resolveAge(row, store.routine);
            const isNow = current?.age.fromMonth === row.fromMonth;
            return (
              <li key={row.fromMonth}>
                <button
                  type="button"
                  className="naptap-routine-age"
                  aria-current={isNow ? "true" : undefined}
                  onClick={() => setEditing(row.fromMonth)}
                >
                  <span className="naptap-routine-age-text">
                    <b>{ageLabel(row, locale)}</b>
                    <small className="naptap-muted naptap-tabular">
                      {fieldLabel("wakeWindow", locale)}{" "}
                      {formatSpan("wakeWindow", resolved.values.wakeWindow)}
                    </small>
                  </span>
                  {resolved.adjusted.size > 0 ? (
                    <span className="naptap-routine-badge">{t(locale, "routine.adjusted")}</span>
                  ) : null}
                  <ChevronRight aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="naptap-account-group" aria-labelledby="routine-notes">
        <h2 id="routine-notes">{t(locale, "routine.notes")}</h2>
        <ul className="naptap-glass naptap-routine-notes">
          {ROUTINE_NOTES.map((key) => (
            <li key={key}>{t(locale, key)}</li>
          ))}
        </ul>
      </section>

      <RoutineAgeSheet
        fromMonth={editing}
        onClose={() => setEditing(null)}
        container={container}
      />
    </div>
  );
}
