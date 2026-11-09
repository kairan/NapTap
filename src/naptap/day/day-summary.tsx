import { t } from "@/naptap/i18n.ts";
import type { JournalTotals } from "@/naptap/domain/journal-layout.ts";
import { formatSummaryDuration } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { feedNoun, sleepCountLine } from "./journal-labels.ts";

export function DaySummary({ locale, totals }: { locale: Locale; totals: JournalTotals }) {
  return (
    <section className="naptap-summary">
      <div className="naptap-kind-sleep">
        <b>{formatSummaryDuration(totals.sleepMs)}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {sleepCountLine(locale, totals.sleepCount)}
        </span>
      </div>
      <div className="naptap-kind-breast">
        <b>{totals.feedCount}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {formatSummaryDuration(totals.feedMs)} {feedNoun(locale, totals.feedCount)}
        </span>
      </div>
      <div className="naptap-kind-diaper">
        <b>{totals.diaperCount}</b>
        <span>
          <i className="naptap-dot" aria-hidden="true" />
          {t(locale, "summary.diapers")}
        </span>
      </div>
    </section>
  );
}
