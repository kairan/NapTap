import { LogButton } from "@/motion/log-button.tsx";
import { fill, t } from "@/naptap/i18n.ts";
import { formatAgo } from "@/naptap/domain/time.ts";
import type { DiaperCondition, HealthEntry, Locale, MedicineEntry } from "@/naptap/domain/types.ts";
import { medicineValueLabel } from "@/naptap/domain/view.ts";
import { DiaperConditionIcons } from "@/naptap/ui/diaper-icons.tsx";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";

type PanelProps = {
  id: string;
  locale: Locale;
  onOpenLogger: (target: LoggerRoute) => void;
};

export function DiaperPanel({
  id,
  locale,
  onLog,
  onOpenLogger,
}: PanelProps & { onLog: (condition: DiaperCondition) => void }) {
  return (
    <div id={id} className="naptap-glass naptap-diaper-panel" data-testid="naptap-diaper-panel">
      <div className="naptap-diaper-acts">
        {(["wet", "dirty", "both"] as const).map((condition) => (
          <LogButton key={condition} className="naptap-button" onClick={() => onLog(condition)}>
            <DiaperConditionIcons condition={condition} />
            {t(locale, `diaper.${condition}`)}
          </LogButton>
        ))}
      </div>
      <button
        type="button"
        className="naptap-form-link"
        onClick={() => onOpenLogger(newOrEdit({ kind: "diaper" }))}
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
    <div id={id} className="naptap-glass naptap-diaper-panel" data-testid="sky-medicine-panel">
      <p className="naptap-medicine-dose">
        <span>
          {prior.name.trim()} · {medicineValueLabel(prior.amount, prior.unit, locale)}
        </span>
        <span className="naptap-medicine-ago">
          {formatAgo(Math.max(0, now - Date.parse(prior.at)), locale)}
        </span>
      </p>
      <LogButton
        className="naptap-button naptap-button-primary naptap-medicine-confirm"
        data-testid="naptap-medicine-confirm"
        onClick={onRepeat}
      >
        {fill(t(locale, "action.medicineAgain"), {
          name: prior.name.trim(),
          dose: medicineValueLabel(prior.amount, prior.unit, locale),
        })}
      </LogButton>
      <button
        type="button"
        className="naptap-form-link"
        onClick={() => onOpenLogger(newOrEdit({ kind: "medicine" }))}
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
    <div id={id} className="naptap-glass naptap-diaper-panel" data-testid="sky-health-panel">
      <p className="naptap-medicine-dose">
        <span>{prior.title.trim()}</span>
        <span className="naptap-medicine-ago">
          {formatAgo(Math.max(0, now - Date.parse(prior.at)), locale)}
        </span>
      </p>
      <LogButton
        className="naptap-button naptap-button-primary naptap-medicine-confirm"
        data-testid="sky-health-confirm"
        onClick={onRepeat}
      >
        {fill(t(locale, "action.repeatNamed"), { name: prior.title.trim() })}
      </LogButton>
      <button
        type="button"
        className="naptap-form-link"
        onClick={() => onOpenLogger(newOrEdit({ kind: "health" }))}
      >
        {t(locale, "action.otherEvent")}
      </button>
    </div>
  );
}
