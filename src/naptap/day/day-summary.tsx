import { t } from "@/naptap/i18n.ts";
import type { JournalTotals } from "@/naptap/domain/journal-layout.ts";
import { formatSummaryDuration } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { feedNoun, napNoun, nightSleepNoun } from "./journal-labels.ts";

// Three sleep figures on the first row (the whole day, the naps, last night), feeds and diapers on
// the second, so none of them has to share a narrow column.
export function DaySummary({ locale, totals }: { locale: Locale; totals: JournalTotals }) {
  return (
    <section className="naptap-summary">
      <div className="naptap-kind-sleep naptap-summary-third">
        <b>{formatSummaryDuration(totals.sleepMs)}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {t(locale, "summary.sleepDay")}
        </span>
      </div>
      <div className="naptap-kind-sleep naptap-summary-third">
        <b>{totals.napCount}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {formatSummaryDuration(totals.napMs)} {napNoun(locale, totals.napCount)}
        </span>
      </div>
      <div className="naptap-kind-sleep naptap-summary-third">
        <b>{totals.nightSleepCount}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {formatSummaryDuration(totals.nightSleepMs)} {nightSleepNoun(locale, totals.nightSleepCount)}
        </span>
      </div>
      <div className="naptap-kind-breast naptap-summary-half">
        <b>{totals.feedCount}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {formatSummaryDuration(totals.feedMs)} {feedNoun(locale, totals.feedCount)}
        </span>
      </div>
      <div className="naptap-kind-diaper naptap-summary-half">
        <b>{totals.diaperCount}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {t(locale, "summary.diapers")}
        </span>
      </div>
    </section>
  );
}
