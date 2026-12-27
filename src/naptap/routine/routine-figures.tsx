import { t } from "@/naptap/i18n.ts";
import {
  formatRoutineMinutes,
  formatSpan,
  ROUTINE_FIELDS,
  WAKE_WINDOW_PARTS,
  wakeWindowAdjusted,
  type ResolvedRoutine,
} from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { fieldLabel, wakeWindowLabel } from "./labels.ts";

/** The figures for one age, the ones the parent changed marked Ajustado. */
export function RoutineFigures({ routine, locale }: { routine: ResolvedRoutine; locale: Locale }) {
  return (
    <dl className="naptap-routine-figures">
      <div className="naptap-routine-windows">
        <dt className="naptap-routine-windows-name">{fieldLabel("wakeWindow", locale)}</dt>
        {WAKE_WINDOW_PARTS.map((part) => (
          <dd key={part} className="naptap-edit-row">
            <span className="naptap-edit-label">{wakeWindowLabel(part, locale)}</span>
            <span className="naptap-edit-value naptap-tabular">
              {wakeWindowAdjusted(routine, part) ? (
                <span className="naptap-routine-badge">{t(locale, "routine.adjusted")}</span>
              ) : null}
              {formatRoutineMinutes(routine.values.wakeWindow[part])}
            </span>
          </dd>
        ))}
      </div>
      {ROUTINE_FIELDS.filter((field) => field !== "wakeWindow" && routine.values[field] !== null).map((field) => (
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
