import { LogButton } from "@/motion/log-button.tsx";
import { fill, t } from "@/daybook/i18n.ts";
import { formatAgo } from "@/daybook/domain/time.ts";
import type { HealthEntry, Locale, MedicineEntry } from "@/daybook/domain/types.ts";
import { medicineValueLabel } from "@/daybook/domain/view.ts";
import type { LoggerTarget } from "@/daybook/logger/logger-target.ts";

type PanelProps = {
  id: string;
  locale: Locale;
  onOpenLogger: (target: LoggerTarget) => void;
};

export function DiaperPanel({
  id,
  locale,
  onLog,
  onOpenLogger,
}: PanelProps & { onLog: (condition: "wet" | "dirty" | "both") => void }) {
  return (
    <div id={id} className="sky-glass sky-diaper-panel" data-testid="sky-diaper-panel">
      <div className="sky-diaper-acts">
        {(["wet", "dirty", "both"] as const).map((condition) => (
          <LogButton key={condition} className="sky-btn" onClick={() => onLog(condition)}>
            {t(locale, `diaper.${condition}`)}
          </LogButton>
        ))}
      </div>
      <button
        type="button"
        className="sky-form-link"
        onClick={() => onOpenLogger({ kind: "diaper", editId: null })}
      >
        {t(locale, "action.fullForm")}
      </button>
    </div>
  );
}

export function MedicinePanel({
  id,
  locale,
  now,
  prior,
  onRepeat,
  onOpenLogger,
}: PanelProps & { now: number; prior: MedicineEntry; onRepeat: () => void }) {
  return (
    <div id={id} className="sky-glass sky-diaper-panel" data-testid="sky-medicine-panel">
      <p className="sky-medicine-dose">
        <span>
          {prior.name.trim()} · {medicineValueLabel(prior.amount, prior.unit, locale)}
        </span>
        <span className="sky-medicine-ago">
          {formatAgo(Math.max(0, now - Date.parse(prior.at)), locale)}
        </span>
      </p>
      <LogButton
        className="sky-btn sky-btn-pri sky-medicine-confirm"
        data-testid="sky-medicine-confirm"
        onClick={onRepeat}
      >
        {fill(t(locale, "action.medicineAgain"), {
          name: prior.name.trim(),
          dose: medicineValueLabel(prior.amount, prior.unit, locale),
        })}
      </LogButton>
      <button
        type="button"
        className="sky-form-link"
        onClick={() => onOpenLogger({ kind: "medicine", editId: null })}
      >
        {t(locale, "action.medicineOtherDose")}
      </button>
    </div>
  );
}

export function HealthPanel({
  id,
  locale,
  now,
  prior,
  onRepeat,
  onOpenLogger,
}: PanelProps & { now: number; prior: HealthEntry; onRepeat: () => void }) {
  return (
    <div id={id} className="sky-glass sky-diaper-panel" data-testid="sky-health-panel">
      <p className="sky-medicine-dose">
        <span>{prior.title.trim()}</span>
        <span className="sky-medicine-ago">
          {formatAgo(Math.max(0, now - Date.parse(prior.at)), locale)}
        </span>
      </p>
      <LogButton
        className="sky-btn sky-btn-pri sky-medicine-confirm"
        data-testid="sky-health-confirm"
        onClick={onRepeat}
      >
        {fill(t(locale, "action.repeatNamed"), { name: prior.title.trim() })}
      </LogButton>
      <button
        type="button"
        className="sky-form-link"
        onClick={() => onOpenLogger({ kind: "health", editId: null })}
      >
        {t(locale, "action.otherEvent")}
      </button>
    </div>
  );
}
