"use client";

import { t } from "./i18n.ts";
import { formatSummaryDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";
import { weekChart } from "./week-chart.ts";

const TRACK_MINUTES = 1440;
const HOUR_LABELS = [0, 6, 12, 18, 24] as const;

export function SkyStatsScreen() {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const chart = weekChart(store.entries, nowDate);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4 pt-4">
      <h1 className="sky-serif shrink-0 text-2xl">{t(locale, "nav.summary")}</h1>
      <p className="sky-stats-legend">
        <span>
          <i className="sky-stat-sleep" aria-hidden="true" />
          {t(locale, "orb.sleep")}
        </span>
        <span>
          <i className="sky-stat-feed" aria-hidden="true" />
          {t(locale, "orb.breast")}
        </span>
        <span>
          <i className="sky-stat-diaper" aria-hidden="true" />
          {t(locale, "orb.diaper")}
        </span>
      </p>
      {chart.averageSleepMs !== null ? (
        <p className="mt-2 shrink-0 text-sm sky-muted">
          {t(locale, "stats.average")}{" "}
          <span className="sky-tabular text-white">
            {formatSummaryDuration(chart.averageSleepMs)}
          </span>
        </p>
      ) : null}
      <div className="sky-glass mt-4 flex min-h-0 flex-1 flex-col overflow-hidden p-3">
        <div className="flex min-h-0 flex-1 gap-1.5" data-testid="sky-week-chart">
          <div className="sky-stats-gutter" aria-hidden="true">
            <span className="sky-stats-day mb-1 shrink-0">&nbsp;</span>
            <div className="sky-stats-scale">
              {HOUR_LABELS.map((hour) => (
                <span
                  key={hour}
                  className={
                    hour === 0
                      ? "sky-stats-hour is-start"
                      : hour === 24
                        ? "sky-stats-hour is-end"
                        : "sky-stats-hour"
                  }
                  style={{ top: `${(hour * 60) / TRACK_MINUTES * 100}%` }}
                >
                  {String(hour).padStart(2, "0")}
                </span>
              ))}
            </div>
            <span className="sky-stats-total mt-1 shrink-0">&nbsp;</span>
          </div>
          {chart.days.map((day) => (
            <div
              key={day.key}
              className="flex min-h-0 min-w-0 flex-1 flex-col items-stretch"
              style={{ flexGrow: day.today ? 1.6 : 1, flexBasis: 0 }}
              data-day={day.key}
              data-today={day.today ? "true" : undefined}
              {...(day.sleepMs > 0 ? { "data-sleep": "" } : {})}
            >
              <span className="sky-stats-day sky-tabular mb-1 shrink-0">
                {day.key.slice(-2)}
              </span>
              <div className="sky-stats-track relative min-h-0 w-full flex-1">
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
              <span className="sky-stats-total sky-tabular mt-1 shrink-0">
                {day.sleepMs > 0 ? formatSummaryDuration(day.sleepMs) : "\u00a0"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
