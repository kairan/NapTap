import { useEffect, useRef } from "react";
import type { DayJournal } from "@/naptap/domain/journal-layout.ts";
import { formatClock } from "@/naptap/domain/time.ts";
import type { LogEntry, EventType, Locale } from "@/naptap/domain/types.ts";
import type { DayNextSleep } from "@/naptap/domain/wake-window.ts";
import { AwakeGap, EventMark, NextSleepBand, SleepBlock, SpanBlock } from "./track-marks.tsx";
import { CANVAS_TOP, HOUR_PX, nowScrollTop, placeEvents, placeSpans, y } from "./journal-placement.ts";

// The day as a column of hours: sleeps and timed events on the left, instants on the right.
export function JournalTrack({
  locale,
  journal,
  nextSleep,
  entries,
  eventTypes,
  activeKey,
  now,
  onEdit,
}: {
  locale: Locale;
  journal: DayJournal;
  /** The window the baby is due to sleep in, where it falls on this day. */
  nextSleep: DayNextSleep | null;
  entries: readonly LogEntry[];
  eventTypes: EventType[];
  activeKey: string;
  now: number;
  onEdit: (id: string) => void;
}) {
  const nowDate = new Date(now);
  const tlRef = useRef<HTMLDivElement>(null);
  const openedOn = useRef<string | null>(null);

  // Open on what matters instead of 00:00: today on now (placed by nowScrollTop), any other
  // day on its first entry. Once per day shown, so the clock ticking never moves a journal
  // the parent is reading.
  const firstMinute = Math.min(
    ...journal.sleepBlocks.map((block) => block.startMinute),
    ...journal.eventRows.map((row) => row.minute),
  );
  const nowMinute = journal.now?.minute ?? null;
  useEffect(() => {
    const el = tlRef.current;
    if (!el || openedOn.current === activeKey) return;
    openedOn.current = activeKey;
    if (nowMinute !== null) {
      const nowY = y(nowMinute) + CANVAS_TOP;
      el.scrollTop = nowScrollTop(nowY, el.clientHeight, el.scrollHeight, 0);
    } else if (Number.isFinite(firstMinute)) {
      el.scrollTop = Math.max(0, y(firstMinute) - HOUR_PX);
    } else {
      el.scrollTop = 0;
    }
  }, [activeKey, nowMinute, firstMinute]);

  const trackHeight = y(1440);
  // Timed events go in the left column with the sleeps; instants stay on the right.
  const placedSpans = placeSpans(
    journal.eventRows.filter((row) => row.endMs !== null),
    journal.sleepBlocks.map((block) => {
      const top = y(block.startMinute);
      return { top, bottom: top + Math.max(16, y(block.endMinute) - top) };
    }),
  );
  const placedEvents = placeEvents(journal.eventRows.filter((row) => row.endMs === null));

  return (
    <div className="naptap-timeline" ref={tlRef}>
      <div className="naptap-canvas" style={{ height: trackHeight }} data-testid="sky-track">
        {Array.from({ length: 25 }, (_, hour) => (
          <div key={hour}>
            <div className="naptap-hour" style={{ top: y(hour * 60) }}>
              {String(hour).padStart(2, "0")}
            </div>
            <div className="naptap-rule" style={{ top: y(hour * 60) }} />
          </div>
        ))}
        <div className="naptap-axis" />
        {journal.now ? (
          <div
            className="naptap-future"
            style={{
              top: y(journal.now.minute),
              height: Math.max(0, trackHeight - y(journal.now.minute)),
            }}
          />
        ) : null}

        {nextSleep ? <NextSleepBand locale={locale} next={nextSleep} /> : null}

        {journal.awakeGaps.map((gap, index) => (
          <AwakeGap key={`gap-${index}`} locale={locale} gap={gap} />
        ))}

        {journal.sleepBlocks.map((block) => (
          <SleepBlock key={block.id} locale={locale} entries={entries} block={block} onEdit={onEdit} />
        ))}

        {placedSpans.map((placed) => (
          <SpanBlock
            key={placed.row.id}
            locale={locale}
            entries={entries}
            eventTypes={eventTypes}
            now={now}
            placed={placed}
            onEdit={onEdit}
          />
        ))}

        {placedEvents.map((placed) => (
          <EventMark
            key={placed.row.id}
            locale={locale}
            entries={entries}
            eventTypes={eventTypes}
            placed={placed}
            onEdit={onEdit}
          />
        ))}

        {journal.now ? (
          <div className="naptap-now" style={{ top: y(journal.now.minute) }}>
            <span>{formatClock(nowDate)}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
