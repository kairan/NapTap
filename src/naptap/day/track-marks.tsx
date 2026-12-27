import type { CSSProperties } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import { t } from "@/naptap/i18n.ts";
import type {
  JournalAwakeGap,
  JournalEventRow,
  JournalSleepBlock,
} from "@/naptap/domain/journal-layout.ts";
import { taggedSleepTitle } from "@/naptap/domain/event-title.ts";
import { formatClock, formatSummaryDuration } from "@/naptap/domain/time.ts";
import type { LogEntry, EventType, Locale } from "@/naptap/domain/types.ts";
import type { DayNextSleep } from "@/naptap/domain/wake-window.ts";
import { nextSleepText } from "@/naptap/today/labels.ts";
import { awakeGapIsShort, SLEEP_THREE_LINES_PX, y } from "./journal-placement.ts";
import {
  rowColor,
  rowIcon,
  rowTitle,
  sleepAriaName,
  sleepBlockLabel,
  spanAriaName,
  spanFace,
  spanMs,
} from "./journal-labels.ts";

/**
 * The window the baby is due to sleep in, across the right of the track, with its times at the
 * right. The same window Hoje names; it says Hoje's line to a screen reader.
 */
export function NextSleepBand({ locale, next }: { locale: Locale; next: DayNextSleep }) {
  const top = y(next.startMinute);
  const height = Math.max(2, y(next.endMinute) - top);
  const from = formatClock(new Date(next.startMs));
  const to = formatClock(new Date(next.endMs));
  // From the instants: an hour-long window can read one clock time when the clocks go back.
  const times = next.endMs - next.startMs < 60_000 ? from : `${from} – ${to}`;
  return (
    <div
      className={`naptap-next-sleep${next.past ? " is-past" : ""}`}
      style={{ top, height }}
      role="note"
      aria-label={nextSleepText(next, locale)}
      data-testid="sky-next-sleep"
    >
      <span aria-hidden="true">
        {t(locale, "journal.nextSleep")} <b>{times}</b>
      </span>
    </div>
  );
}

export function AwakeGap({ locale, gap }: { locale: Locale; gap: JournalAwakeGap }) {
  const gapMs = gap.endMs - gap.startMs;
  const top = y(gap.startMinute) + 4;
  const height = Math.max(18, y(gap.endMinute) - top - 4);
  const classes = ["naptap-wake"];
  if (gap.toNow) classes.push("is-live");
  if (awakeGapIsShort(height, gapMs)) classes.push("is-short");
  return (
    <div
      className={classes.join(" ")}
      style={{ top, height }}
      data-gap-tonow={gap.toNow ? "true" : "false"}
    >
      {gap.toNow ? (
        <span>
          {t(locale, "journal.awakeFor")}
          <b>{formatSummaryDuration(gapMs)}</b>
        </span>
      ) : (
        <b>{formatSummaryDuration(gapMs)}</b>
      )}
    </div>
  );
}

export function SleepBlock({
  locale,
  entries,
  block,
  onEdit,
}: {
  locale: Locale;
  entries: readonly LogEntry[];
  block: JournalSleepBlock;
  onEdit: (id: string) => void;
}) {
  const top = y(block.startMinute);
  const height = Math.max(16, y(block.endMinute) - top);
  const start = new Date(block.startMs);
  const end = new Date(block.endMs);
  const length = block.endMs - block.startMs;
  const short = height < 40;
  // Name and duration take a line each; the times need a third, so they only show
  // where the block has the room. They stay in the accessible name either way.
  const roomy = height >= SLEEP_THREE_LINES_PX;
  const look = { kind: block.kind, running: block.open };
  return (
    <button
      type="button"
      data-entry-id={block.id}
      className={[
        "naptap-sleep",
        "naptap-kind-sleep",
        `is-${block.kind}`,
        block.open ? "is-open" : "",
        block.startMinute === 0 ? "is-edge" : "",
        short ? "is-short" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          top,
          height,
          "--sleep-reach": `${Math.max(0, (44 - height) / 2)}px`,
        } as CSSProperties
      }
      aria-label={sleepAriaName(entries, block, locale)}
      onClick={() => onEdit(block.id)}
    >
      {/* A block with room for two lines carries the tag; a short one keeps its colour alone. */}
      <b>
        {short ? (
          <span className="naptap-sleep-name">{sleepBlockLabel(entries, block, locale)}</span>
        ) : (
          <span className="naptap-sleep-head">
            <span className="naptap-sleep-name">{taggedSleepTitle(look, locale)}</span>
            <SleepTag look={look} locale={locale} />
          </span>
        )}
        {short && length > 0 ? <span aria-hidden="true">·</span> : null}
        {length > 0 ? <span className="naptap-sleep-duration">{formatSummaryDuration(length)}</span> : null}
      </b>
      {!roomy ? null : block.open ? (
        <span>{t(locale, "timer.inProgress")}</span>
      ) : (
        <span>
          {formatClock(start)} – {formatClock(end)}
        </span>
      )}
    </button>
  );
}

export function SpanBlock({
  locale,
  entries,
  eventTypes,
  now,
  placed: { row, top, height, up, down },
  onEdit,
}: {
  locale: Locale;
  entries: readonly LogEntry[];
  eventTypes: EventType[];
  now: number;
  placed: { row: JournalEventRow; top: number; height: number; up: number; down: number };
  onEdit: (id: string) => void;
}) {
  const start = new Date(row.atMs);
  const end = new Date(row.endMs ?? row.atMs);
  const title = rowTitle(entries, eventTypes, row, locale);
  const length = spanMs(entries, row, now);
  const lengthLabel = length >= 60_000 ? formatSummaryDuration(length) : "";
  const roomy = height >= SLEEP_THREE_LINES_PX;
  return (
    <button
      type="button"
      data-entry-id={row.id}
      className={[
        "naptap-span",
        `naptap-kind-${row.kind}${rowColor(eventTypes, row)}`,
        row.open ? "is-open" : "",
        height < 40 ? "is-short" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          top,
          height,
          "--span-up": `${up}px`,
          "--span-down": `${down}px`,
        } as CSSProperties
      }
      aria-label={spanAriaName(row, title, lengthLabel, locale)}
      onClick={() => onEdit(row.id)}
    >
      <b>
        <span className="naptap-span-icon" aria-hidden="true">
          {row.kind === "custom" ? (
            <ActivityGlyph kind="custom" icon={rowIcon(eventTypes, row)} size="row" />
          ) : (
            <ActivityGlyph kind={row.kind} size="row" />
          )}
        </span>
        <span className="naptap-span-name">{spanFace(entries, row, title, locale)}</span>
        {lengthLabel ? <span className="naptap-span-duration">{lengthLabel}</span> : null}
      </b>
      {!roomy ? null : row.open ? (
        <span>{t(locale, "timer.inProgress")}</span>
      ) : (
        <span>
          {formatClock(start)} – {formatClock(end)}
        </span>
      )}
    </button>
  );
}

export function EventMark({
  locale,
  entries,
  eventTypes,
  placed: { row, pin, top, up, down },
  onEdit,
}: {
  locale: Locale;
  entries: readonly LogEntry[];
  eventTypes: EventType[];
  placed: { row: JournalEventRow; pin: number; top: number; up: number; down: number };
  onEdit: (id: string) => void;
}) {
  const at = new Date(row.atMs);
  const icon = rowIcon(eventTypes, row);
  const color = rowColor(eventTypes, row);
  const title = rowTitle(entries, eventTypes, row, locale);
  return (
    <div>
      <span className={`naptap-pin naptap-kind-${row.kind}${color}`} style={{ top: pin }} aria-hidden="true" />
      <button
        type="button"
        data-entry-id={row.id}
        className={`naptap-instant naptap-kind-${row.kind}${color}${row.open ? " is-open" : ""}`}
        style={
          {
            top,
            "--ev-up": `${up}px`,
            "--ev-down": `${down}px`,
          } as CSSProperties
        }
        aria-label={`${formatClock(at)} ${title}`}
        onClick={() => onEdit(row.id)}
      >
        <time>{formatClock(at)}</time>
        <span className="naptap-instant-icon">
          {row.kind === "custom" ? (
            <ActivityGlyph kind="custom" icon={icon} size="row" />
          ) : (
            <ActivityGlyph kind={row.kind} size="row" />
          )}
        </span>
        <span className="naptap-instant-text">{title}</span>
      </button>
    </div>
  );
}
