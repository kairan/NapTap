"use client";

import { t } from "./i18n.ts";
import { SkyDiaSwitch, type DiaView } from "./sky-dia-switch";
import { formatSummaryDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";
import { weekChart } from "./week-chart.ts";

const TRACK_MINUTES = 1440;

export function SkyStatsScreen({
  view,
  onView,
}: {
  view: DiaView;
  onView: (view: DiaView) => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const chart = weekChart(store.entries, nowDate);

  return (
    <div className="sky-stats">
      <SkyDiaSwitch locale={locale} view={view} onView={onView} />
      <h1 className="sr-only">{t(locale, "nav.statistics")}</h1>
      <section className="sky-glass sky-stats-card" aria-labelledby="sky-stats-title">
        <h2 id="sky-stats-title" className="sky-serif text-xl">
          {t(locale, "stats.title")}
        </h2>
        {chart.averageSleepMs !== null ? (
          <p className="mt-1 text-sm sky-muted">
            <span className="sky-serif text-lg text-white sky-tabular">
              {formatSummaryDuration(chart.averageSleepMs)}
            </span>{" "}
            {t(locale, "stats.averageSleep")}
          </p>
        ) : null}
        <div className="sky-stats-chart" data-testid="sky-week-chart">
          {chart.days.map((day) => (
            <div
              key={day.key}
              className="flex min-w-0 flex-col items-center"
              style={{ flexGrow: day.today ? 1.6 : 1, flexBasis: 0 }}
              data-day={day.key}
              data-today={day.today ? "true" : undefined}
              {...(day.sleepMs > 0 ? { "data-sleep": "" } : {})}
            >
              <span className="mb-1 text-xs sky-tabular sky-muted">
                {day.key.slice(-2)}
              </span>
              <div className="sky-stats-track relative w-full flex-1 min-h-[120px]">
                {day.sleepBlocks.map((block, index) => (
                  <div
                    key={`${day.key}-sleep-${index}`}
                    className="sky-stat-sleep absolute inset-x-0 rounded-sm"
                    style={{
                      top: `${(block.startMinute / TRACK_MINUTES) * 100}%`,
                      height: `${((block.endMinute - block.startMinute) / TRACK_MINUTES) * 100}%`,
                      minHeight: block.endMinute > block.startMinute ? 2 : 0,
                    }}
                  />
                ))}
                {day.feedMinutes.map((minute, index) => (
                  <span
                    key={`${day.key}-feed-${index}`}
                    className="sky-stat-feed absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                    style={{ top: `${(minute / TRACK_MINUTES) * 100}%` }}
                  />
                ))}
                {day.diaperMinutes.map((minute, index) => (
                  <span
                    key={`${day.key}-diaper-${index}`}
                    className="sky-stat-diaper absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                    style={{ top: `${(minute / TRACK_MINUTES) * 100}%` }}
                  />
                ))}
              </div>
              {day.sleepMs > 0 ? (
                <span className="mt-1 text-[13px] sky-tabular leading-tight text-center">
                  {formatSummaryDuration(day.sleepMs)}
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <ul className="sky-stats-legend">
          <li>
            <span className="sky-stat-sleep h-3 w-1.5 rounded-sm" aria-hidden="true" />
            {t(locale, "sleep.title")}
          </li>
          <li>
            <span className="sky-stat-feed h-2 w-2 rounded-full" aria-hidden="true" />
            {t(locale, "breast.title")}
          </li>
          <li>
            <span className="sky-stat-diaper h-2 w-2 rounded-full" aria-hidden="true" />
            {t(locale, "diaper.title")}
          </li>
        </ul>
        <p className="mt-2 text-xs sky-muted">{t(locale, "stats.legend")}</p>
      </section>
    </div>
  );
}
