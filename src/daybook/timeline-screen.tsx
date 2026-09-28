"use client";

import { Download, X } from "lucide-react";
import { dayKey, startOfDay } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { DayStrip } from "./day-strip";
import { t } from "./i18n.ts";
import type { ActivityKind } from "./types.ts";
import { timelineDays } from "./view.ts";
import { useDaybook } from "./store.tsx";

const FILTER_KINDS: ActivityKind[] = [
  "sleep",
  "breast",
  "medicine",
  "diaper",
  "health",
];

export function TimelineScreen({
  filter,
  onFilter,
  pinnedDay,
  onPickDay,
}: {
  filter: ActivityKind | "all";
  onFilter: (filter: ActivityKind | "all") => void;
  pinnedDay: string | null;
  onPickDay: (dayKey: string) => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const todayKey = dayKey(nowDate);
  const days = timelineDays(
    store.entries,
    nowDate,
    filter,
    pinnedDay,
    locale,
  );
  const nowMinute =
    (nowDate.getTime() - startOfDay(nowDate).getTime()) / 60_000;

  function pickFilter(kind: ActivityKind) {
    onFilter(filter === kind ? "all" : kind);
  }

  return (
    <div className="daybook flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-medium">{t(locale, "timeline.title")}</h1>
          <button
            type="button"
            className="p-1 text-muted-foreground"
            aria-label="Download"
            data-inert="true"
          >
            <Download className="size-5" aria-hidden="true" />
          </button>
        </div>

        <input
          type="date"
          className="rounded-md border bg-background px-3 py-2 text-sm"
          value={pinnedDay ?? todayKey}
          onChange={(event) => {
            if (event.target.value) onPickDay(event.target.value);
          }}
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-full border transition-transform duration-150 active:scale-95"
            onClick={() => onFilter("all")}
            aria-label="Clear filter"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
          {FILTER_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className={`rounded-full transition-[box-shadow,transform] duration-200 active:scale-95 ${
                filter === kind
                  ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                  : ""
              }`}
              onClick={() => pickFilter(kind)}
            >
              <ActivityGlyph kind={kind} size="circle" />
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-6">
          {days.map((day, index) => (
            <section
              key={day.key}
              className="daybook-rise flex flex-col gap-1"
              style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
            >
              <p className="text-sm font-medium capitalize">{day.weekday}</p>
              <DayStrip
                day={day}
                showNow={day.key === todayKey}
                nowMinute={day.key === todayKey ? nowMinute : undefined}
              />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
