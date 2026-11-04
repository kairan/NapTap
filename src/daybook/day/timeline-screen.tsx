"use client";

import { CalendarDays } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { dayKey } from "@/lib/time.ts";
import { minuteOfDay } from "@/daybook/domain/journal-layout.ts";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { colorClass } from "@/daybook/ui/event-color.ts";
import { DayStrip } from "./day-strip";
import { t } from "@/daybook/i18n.ts";
import type { ActivityKind, EventType, Locale } from "@/daybook/domain/types.ts";
import { dateLine, dayBounds, parseDayKey, timelineDays } from "@/daybook/domain/view.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { useSideScroll } from "@/daybook/ui/use-side-scroll.ts";

const FILTER_KINDS: ActivityKind[] = ["sleep", "breast", "medicine", "diaper", "health"];

function kindFilterLabel(locale: Locale, kind: ActivityKind) {
  if (kind === "sleep") return t(locale, "orb.sleep");
  if (kind === "breast") return t(locale, "orb.breast");
  if (kind === "medicine") return t(locale, "orb.medicine");
  if (kind === "diaper") return t(locale, "diaper.title");
  return t(locale, "health.title");
}

function customFilterKey(type: EventType) {
  return `custom:${type.id}`;
}

// The multi-day screen ("Semana" in Dia): many days at once, one filter, a pinned day.
export function SkyTimelineScreen({
  filter,
  onFilter,
  pinnedDay,
  onPickDay,
  viewSwitch,
}: {
  filter: string;
  onFilter: (filter: string) => void;
  pinnedDay: string | null;
  onPickDay: (dayKey: string | null) => void;
  // Flips Semana back to Diário; drawn beside the date.
  viewSwitch: ReactNode;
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
  const nowMinute = minuteOfDay(nowDate.getTime(), nowDate);
  const dateInput = useRef<HTMLInputElement>(null);
  const filterRow = useSideScroll(store.eventTypes.length);
  const shownDay = pinnedDay ?? todayKey;

  function pickFilter(kind: string) {
    onFilter(filter === kind ? "all" : kind);
  }

  function pickDay(value: string) {
    if (!value || value === todayKey) onPickDay(null);
    else onPickDay(value);
  }

  function openPicker() {
    // The browser shows the date in its own language; the label above it is ours.
    try {
      dateInput.current?.showPicker?.();
    } catch {
      // Not allowed without a user gesture or not supported: the input itself still works.
    }
  }

  const filters = [
    ...FILTER_KINDS.map((kind) => ({
      key: kind as string,
      label: kindFilterLabel(locale, kind),
      glyph: <ActivityGlyph kind={kind} size="row" />,
      tone: kind,
    })),
    ...store.eventTypes.map((type) => ({
      key: customFilterKey(type),
      label: type.name,
      glyph: <ActivityGlyph kind="custom" icon={type.icon} size="row" />,
      tone: `custom${colorClass(type)}`,
    })),
  ];

  return (
    <div className="sky-wk" data-testid="sky-timeline">
      <h1 className="sr-only">{t(locale, "dia.view.week")}</h1>

      <div className="sky-wk-bar">
        <div className="sky-wk-top">
          <label className="sky-wk-date sky-glass">
            <CalendarDays aria-hidden="true" />
            <span>{dateLine(parseDayKey(shownDay), nowDate, locale)}</span>
            <input
              ref={dateInput}
              type="date"
              lang={locale}
              data-action="timeline-day"
              aria-label={dateLine(parseDayKey(shownDay), nowDate, locale)}
              min={bounds.first}
              max={bounds.last}
              value={shownDay}
              onClick={openPicker}
              onChange={(event) => pickDay(event.target.value)}
            />
          </label>
          {viewSwitch}
        </div>

        <div className="sky-wk-filters" ref={filterRow}>
          {filters.map((item) => (
            <button
              key={item.key}
              type="button"
              data-action="timeline-filter"
              data-kind={item.key}
              aria-label={item.label}
              aria-pressed={filter === item.key}
              className={`sky-wk-chip sky-k-${item.tone}${
                filter === "all" || filter === item.key ? "" : " is-dim"
              }`}
              onClick={() => pickFilter(item.key)}
            >
              {item.glyph}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sky-wk-days">
        {days.map((day, index) => (
          <section
            key={day.key}
            data-day={day.key}
            className="daybook-rise sky-wk-day"
            style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
          >
            <h2>{dateLine(parseDayKey(day.key), nowDate, locale)}</h2>
            <DayStrip
              day={day}
              showNow={day.key === todayKey}
              nowMinute={day.key === todayKey ? nowMinute : undefined}
              labels={{ locale, eventTypes: store.eventTypes }}
            />
          </section>
        ))}
      </div>
    </div>
  );
}
