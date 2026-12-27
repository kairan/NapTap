import { useId } from "react";
import type { DayPlan } from "@/naptap/domain/day-plan.ts";
import type { RoutineValues } from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { DayPlanCard } from "@/naptap/ui/day-plan-card.tsx";

/**
 * Plano de hoje on Hoje: the day as the log has it. Trying a day out belongs to Rotina (ADR 0013),
 * so Simular goes there and nothing here opens.
 */
export function TodayPlan({
  plan,
  values,
  now,
  locale,
  onTryDay,
}: {
  plan: Extract<DayPlan, { kind: "plan" }>;
  values: RoutineValues;
  now: number;
  locale: Locale;
  onTryDay: () => void;
}) {
  const titleId = useId();
  return (
    <section className="naptap-account-group naptap-today-plan" aria-labelledby={titleId}>
      <div className="naptap-plan-head">
        <h2 id={titleId}>{t(locale, "plan.title")}</h2>
        <button type="button" className="naptap-plan-action" onClick={onTryDay}>
          {t(locale, "plan.try")}
        </button>
      </div>
      <DayPlanCard plan={plan} values={values} now={now} locale={locale} />
    </section>
  );
}
