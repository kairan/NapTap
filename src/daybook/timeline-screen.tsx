"use client";

import { X } from "lucide-react";
import { dayKey, startOfDay } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { DayStrip } from "./day-strip";
import { t } from "./i18n.ts";
import type { ActivityKind, EventType, Locale } from "./types.ts";
import {
  dateLine,
  dayBounds,
  parseDayKey,
  timelineDays,
} from "./view.ts";
import { useDaybook } from "./store.tsx";

export const FILTER_KINDS: ActivityKind[] = [
  "sleep",
  "breast",
  "medicine",
  "diaper",
  "health",
];

export function kindFilterLabel(locale: Locale, kind: ActivityKind) {
  if (kind === "sleep") return t(locale, "sleep.title");
  if (kind === "breast") return t(locale, "breast.title");
  if (kind === "medicine") return t(locale, "medicine.title");
  if (kind === "diaper") return t(locale, "diaper.title");
  return t(locale, "health.title");
}

export function customFilterKey(type: EventType) {
  return `custom:${type.id}`;
}

export function TimelineScreen({
  filter,
  onFilter,
  pinnedDay,
  onPickDay,
}: {
  filter: string;
  onFilter: (filter: string) => void;
  pinnedDay: string | null;
  onPickDay: (dayKey: string | null) => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const todayKey = dayKey(nowDate);
  const bounds = dayBounds(store.entries, nowDate);
  const days = timelineDays(
    store.entries,
    nowDate,
    filter,
    pinnedDay,
    locale,
    store.eventTypes,
  );
  const nowMinute =
    (nowDate.getTime() - startOfDay(nowDate).getTime()) / 60_000;

  function pickFilter(kind: string) {
    onFilter(filter === kind ? "all" : kind);
  }

  function pickDay(value: string) {
    if (!value || value === todayKey) onPickDay(null);
    else onPickDay(value);
  }

  return (
    <div className="daybook flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-medium">{t(locale, "timeline.title")}</h1>
        </div>

        <input
          type="date"
          data-action="timeline-day"
          className="rounded-md border bg-background px-3 py-2 text-sm outline-none"
          min={bounds.first}
          max={bounds.last}
          value={pinnedDay ?? todayKey}
          onChange={(event) => pickDay(event.target.value)}
        />

        <div className="flex items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            data-action="timeline-filter-clear"
            className="flex size-9 items-center justify-center rounded-full border transition-transform duration-150 active:scale-95 outline-none"
            onClick={() => onFilter("all")}
            aria-label={t(locale, "timeline.filterClear")}
            aria-pressed={filter === "all"}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
          {FILTER_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              data-action="timeline-filter"
              data-kind={kind}
              aria-label={kindFilterLabel(locale, kind)}
              aria-pressed={filter === kind}
              className={`rounded-full outline-none transition-[box-shadow,transform,opacity] duration-200 active:scale-95 ${
                filter === "all" || filter === kind
                  ? ""
                  : "opacity-40"
              } ${
                filter === kind
                  ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                  : ""
              }`}
              onClick={() => pickFilter(kind)}
            >
              <ActivityGlyph kind={kind} size="circle" />
            </button>
          ))}
          {store.eventTypes.map((type) => {
            const key = customFilterKey(type);
            return (
              <button
                key={type.id}
                type="button"
                data-action="timeline-filter"
                data-kind={key}
                aria-label={type.name}
                aria-pressed={filter === key}
                className={`shrink-0 rounded-full outline-none transition-[box-shadow,transform,opacity] duration-200 active:scale-95 ${
                  filter === "all" || filter === key ? "" : "opacity-40"
                } ${
                  filter === key
                    ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                    : ""
                }`}
                onClick={() => pickFilter(key)}
              >
                <ActivityGlyph kind="custom" icon={type.icon} size="circle" />
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-6">
          {days.map((day, index) => (
            <section
              key={day.key}
              data-day={day.key}
              className="daybook-rise flex flex-col gap-1"
              style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
            >
              <p className="text-sm font-medium">
                {dateLine(parseDayKey(day.key), nowDate, locale)}
              </p>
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
