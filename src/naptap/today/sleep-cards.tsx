import { t } from "@/naptap/i18n.ts";
import type { Bedtime } from "@/naptap/domain/bedtime.ts";
import type { NapAllowance } from "@/naptap/domain/nap-total.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { bedtimeText, napAllowanceText, napTotalText } from "./labels.ts";

/**
 * The two figures a parent weighs before waking the baby from a late nap: today's naps, and when
 * tonight's night sleep is due. They sit under the day bar; they only
 * inform, so neither is a button.
 */
export function SleepCards({
  locale,
  napTotal,
  allowance,
  bedtime,
}: {
  locale: Locale;
  napTotal: { count: number; ms: number };
  /** The nap time for the baby's age, or null without one (no birth date, 13 months and up). */
  allowance: NapAllowance | null;
  bedtime: Bedtime;
}) {
  const naps = napTotalText(napTotal, locale);
  const night = bedtimeText(bedtime, locale);
  return (
    <div className="naptap-sleep-cards">
      <div
        className="naptap-glass naptap-sleep-card"
        data-card="nap"
        data-testid="nap-total"
        {...(allowance ? { "data-place": allowance.place } : {})}
      >
        <span className="naptap-sleep-card-label">
          <ActivityGlyph kind="sleep" sleep={{ kind: "nap", running: false }} size="row" />
          {t(locale, "today.napTotal")}
        </span>
        <span className="naptap-sleep-card-value naptap-tabular">
          <b>{naps.value}</b> <small>· {naps.detail}</small>
        </span>
        {allowance ? <span className="naptap-sleep-card-note">{napAllowanceText(allowance, locale)}</span> : null}
      </div>
      <div className="naptap-glass naptap-sleep-card" data-card="night" data-testid="bedtime">
        <span className="naptap-sleep-card-label">
          <ActivityGlyph kind="sleep" sleep={{ kind: "night", running: false }} size="row" />
          {t(locale, "today.bedtime")}
        </span>
        <span className="naptap-sleep-card-value naptap-tabular">
          <b>{night.value}</b>
        </span>
        {night.note ? <span className="naptap-sleep-card-note naptap-tabular">{night.note}</span> : null}
      </div>
    </div>
  );
}
