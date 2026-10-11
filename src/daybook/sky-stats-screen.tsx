"use client";

import { t } from "./i18n.ts";
import { formatSummaryDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";
import { weekChart } from "./week-chart.ts";

const TRACK_MINUTES = 1440;

export function SkyStatsScreen() {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const chart = weekChart(store.entries, nowDate);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4 pt-4">
      <h1 className="sky-serif shrink-0 text-2xl">{t(locale, "nav.statistics")}</h1>
      {chart.averageSleepMs !== null ? (
        <p className="mt-2 shrink-0 text-sm sky-muted">
          {t(locale, "stats.average")}{" "}
          <span className="sky-tabular text-white">
            {formatSummaryDuration(chart.averageSleepMs)}
          </span>
        </p>
      ) : null}
      <div className="sky-glass mt-4 min-h-0 flex-1 overflow-x-auto p-3">
        <div className="flex min-h-[200px] gap-1.5" data-testid="sky-week-chart">
          {chart.days.map((day) => (
            <div
              key={day.key}
              className="flex min-w-0 flex-col items-center"
              style={{ flexGrow: day.today ? 1.6 : 1, flexBasis: 0 }}
              data-day={day.key}
              data-today={day.today ? "true" : undefined}
              {...(day.sleepMs > 0 ? { "data-sleep": "" } : {})}
            >
              <span className="mb-1 text-[10px] sky-tabular sky-muted">
                {day.key.slice(-2)}
              </span>
              <div className="sky-stats-track relative w-full flex-1 min-h-[120px]">
                {day.sleepBlocks.map((block, index) => (
                  <div
                    key={`${day.key}-sleep-${index}`}
                    className="absolute inset-x-0 rounded-sm"
                    style={{
                      top: `${(block.startMinute / TRACK_MINUTES) * 100}%`,
                      height: `${((block.endMinute - block.startMinute) / TRACK_MINUTES) * 100}%`,
                      backgroundColor: "#3a46b0",
                      minHeight: block.endMinute > block.startMinute ? 2 : 0,
                    }}
                  />
                ))}
                {day.feedMinutes.map((minute, index) => (
                  <span
                    key={`${day.key}-feed-${index}`}
                    className="absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                    style={{
                      top: `${(minute / TRACK_MINUTES) * 100}%`,
                      backgroundColor: "#ffb3cf",
                    }}
                  />
                ))}
                {day.diaperMinutes.map((minute, index) => (
                  <span
                    key={`${day.key}-diaper-${index}`}
                    className="absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                    style={{
                      top: `${(minute / TRACK_MINUTES) * 100}%`,
                      backgroundColor: "#8fe8dc",
                    }}
                  />
                ))}
              </div>
              {day.sleepMs > 0 ? (
                <span className="mt-1 text-[9px] sky-tabular leading-tight text-center">
                  {formatSummaryDuration(day.sleepMs)}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
