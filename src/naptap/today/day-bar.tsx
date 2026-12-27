import type { DayJournal, JournalEventRow } from "@/naptap/domain/journal-layout.ts";
import type { EventType } from "@/naptap/domain/types.ts";
import { colorClass } from "@/naptap/ui/event-color.ts";

const percent = (minute: number) => (Math.min(1440, Math.max(0, minute)) / 1440) * 100;

/**
 * Where a stretch of the day sits on the bar, which runs from midnight to midnight. It is held by
 * its end: one too short to see is widened into the past, not under the sun at now.
 */
export function barSpan(startMinute: number, endMinute: number): { right: string; width: string } {
  const start = percent(startMinute);
  const end = Math.max(start, percent(endMinute));
  return { right: `${100 - end}%`, width: `${end - start}%` };
}

const barPoint = (minute: number) => ({ left: `${percent(minute)}%` });

/** One logged event in its activity's colour: a timed one on the line, an instant as a dot over it. */
function BarEvent({ row, eventTypes }: { row: JournalEventRow; eventTypes: readonly EventType[] }) {
  const timed = row.endMinute !== null;
  const color = row.kind === "custom" ? colorClass(eventTypes.find((type) => type.id === row.typeId)) : "";
  return (
    <span
      className={`${timed ? "naptap-day-bar-timed" : "naptap-day-bar-dot"}${color}`}
      data-kind={row.kind}
      style={row.endMinute === null ? barPoint(row.minute) : barSpan(row.minute, row.endMinute)}
      {...(row.open ? { "data-running": "" } : {})}
    />
  );
}

/**
 * Today from 0h to 24h in one thin line: the sleeps, the feeds and timers, the typical stretch of
 * being awake ahead, and the sun (the moon in the night sky) at now. What has no length is a dot
 * over the line.
 */
export function DayBar({
  journal,
  eventTypes,
  wakeBand,
  description,
}: {
  journal: DayJournal;
  eventTypes: readonly EventType[];
  /** The typical stretch of being awake for the baby's age. */
  wakeBand: { startMinute: number; endMinute: number } | null;
  /** Where time awake sits against that stretch, for a screen reader; null when nothing says it. */
  description: string | null;
}) {
  return (
    <div
      className="naptap-day-bar"
      {...(description ? { role: "img", "aria-label": description } : { "aria-hidden": true })}
    >
      {journal.now ? (
        <span className="naptap-day-bar-past" style={barSpan(0, journal.now.minute)} />
      ) : null}
      {wakeBand ? (
        <span
          className="naptap-day-bar-typical"
          style={barSpan(wakeBand.startMinute, wakeBand.endMinute)}
          data-testid="sky-wake-band"
        />
      ) : null}
      {journal.sleepBlocks.map((block) => (
        <span
          key={block.id}
          className="naptap-day-bar-sleep"
          style={barSpan(block.startMinute, block.endMinute)}
          {...(block.open ? { "data-running": "" } : {})}
        />
      ))}
      {/* After the sleeps, so a feed in the night shows on it. */}
      {journal.eventRows.map((row) => (
        <BarEvent key={row.id} row={row} eventTypes={eventTypes} />
      ))}
      {journal.now ? <span className="sky-sun" style={barPoint(journal.now.minute)} /> : null}
    </div>
  );
}
