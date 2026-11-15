"use client";

import { CalendarDays } from "lucide-react";
import { dayKey } from "@/naptap/domain/time.ts";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { minuteOfDay } from "@/naptap/domain/journal-layout.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { DayStrip } from "./day-strip";
import { t } from "@/naptap/i18n.ts";
import type { ActivityKind, EventType, Locale } from "@/naptap/domain/types.ts";
import { dateLine, dayBounds, parseDayKey, timelineDays } from "@/naptap/domain/view.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useSideScroll } from "@/naptap/ui/use-side-scroll.ts";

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
export function TimelineScreen({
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
  const { store, now } = useLog();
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
    <div className="naptap-week" data-testid="sky-timeline">
      <h1 className="sr-only">{t(locale, "dia.view.week")}</h1>

      <div className="naptap-week-bar">
        <div className="naptap-week-top">
          <label className="naptap-week-date naptap-glass">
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

        <div className="naptap-week-filters" ref={filterRow}>
          {filters.map((item) => (
            <button
              key={item.key}
              type="button"
              data-action="timeline-filter"
              data-kind={item.key}
              aria-label={item.label}
              aria-pressed={filter === item.key}
              className={`naptap-week-chip naptap-kind-${item.tone}${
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

      <div className="naptap-week-days">
        {days.map((day, index) => (
          <section
            key={day.key}
            data-day={day.key}
            className="naptap-rise naptap-week-day"
            style={{ "--naptap-rise-index": Math.min(index, 8) } as CSSProperties}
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
