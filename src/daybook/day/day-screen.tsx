"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { dayKey, isSameDay } from "@/lib/time.ts";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { babyInitial } from "@/daybook/domain/baby-initial.ts";
import { colorClass } from "@/daybook/ui/event-color.ts";
import { eventRowTitle, sleepEntryTitle } from "@/daybook/domain/event-title.ts";
import { dayJournal } from "@/daybook/domain/journal-layout.ts";
import { sideLetter, t } from "@/daybook/i18n.ts";
import type { JournalEventRow } from "@/daybook/domain/journal-layout.ts";
import type { LoggerTarget } from "@/daybook/logger/logger-target.ts";
import { sleepActiveMs } from "@/daybook/domain/log.ts";
import { nowState } from "@/daybook/domain/now-state.ts";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";
import { formatClock, formatDuration, formatSummaryDuration } from "@/daybook/domain/time.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { useSideScroll } from "@/daybook/ui/use-side-scroll.ts";
import { useModalFocus } from "@/daybook/ui/use-modal-focus.ts";
import type { ActivityKind, EventIcon, Locale, SleepEntry } from "@/daybook/domain/types.ts";
import { dateLine, parseDayKey } from "@/daybook/domain/view.ts";

const HOUR_PX = 44;
// Below this a gap block cannot hold the label above the duration on two lines.
const AWAKE_TWO_LINES_PX = 38;

function awakeGapIsShort(height: number, gapMs: number): boolean {
  if (height >= AWAKE_TWO_LINES_PX) return false;
  const totalMinutes = Math.floor(gapMs / 60_000);
  // One-line nowrap fits "47min" but not "acordado há" + "1h 1min" in 112px.
  return totalMinutes < 60;
}
// A sleep block this tall holds its name, its duration and its times on three lines.
const SLEEP_THREE_LINES_PX = 66;
// .sky-canvas margin-top. The scroller already ends above the tab bar, so the
// scroll inset is 0; this margin is part of the now line's offset.
const CANVAS_TOP = 14;

export function nowScrollTop(
  nowY: number,
  clientHeight: number,
  scrollHeight: number,
  insetBottom: number,
): number {
  const visibleHeight = Math.max(0, clientHeight - insetBottom);
  const target = nowY - (2 / 3) * visibleHeight;
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  return Math.min(maxScroll, Math.max(0, target));
}

function sleepCountLine(locale: Locale, count: number): string {
  if (count === 1) return t(locale, "journal.sleepOne");
  return t(locale, "journal.sleepMany").replace("{n}", String(count));
}

function feedNoun(locale: Locale, count: number): string {
  return t(locale, count === 1 ? "journal.feedNoun" : "journal.feedsNoun");
}

function registerOrbLabel(locale: Locale, kind: "sleep" | "breast") {
  return t(locale, `orb.${kind}`);
}

function registerTitleLabel(locale: Locale, kind: "diaper" | "medicine" | "health") {
  return t(locale, `${kind}.title`);
}

function monthLabel(day: Date, locale: Locale): string {
  return day
    .toLocaleDateString(locale === "pt" ? "pt-PT" : "en", { month: "short" })
    .replace(".", "");
}

function fullDateLabel(day: Date, locale: Locale): string {
  return day.toLocaleDateString(locale === "pt" ? "pt-PT" : "en", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const PT_WEEKDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const EN_WEEKDAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

type DayScreenProps = {
  day: Date;
  onEdit: (id: string) => void;
  onOpenLogger: (target: LoggerTarget) => void;
  onAvatar: () => void;
  onSelectDay: (key: string) => void;
  onQuickLog: (action: QuickAction) => void;
  // Flips Dia to Semana; drawn beside the avatar.
  viewSwitch: ReactNode;
};

function y(minute: number): number {
  return (minute / 60) * HOUR_PX;
}

// Each block is 28px tall and its tap area reaches `EVENT_REACH` past it on both sides (44px in
// all). Blocks sit at least `EVENT_GAP` apart, so close events split the space between them:
// the reaches never overlap, and a tap lands on the nearest block.
const EVENT_H = 28;
const EVENT_GAP = 4;
const EVENT_REACH = 8;

function placeEvents(rows: readonly JournalEventRow[]) {
  const placed: { row: JournalEventRow; pin: number; top: number; up: number; down: number }[] =
    [];
  let lastBottom = -Infinity;
  for (const row of [...rows].sort((a, b) => a.minute - b.minute)) {
    const pin = y(row.minute);
    const top = Math.max(pin - 14, lastBottom + EVENT_GAP);
    const up = Math.min(EVENT_REACH, (top - lastBottom) / 2);
    const before = placed[placed.length - 1];
    if (before) before.down = up;
    placed.push({ row, pin, top, up, down: EVENT_REACH });
    lastBottom = top + EVENT_H;
  }
  return placed;
}

// A timed event (a feed, a timer) is drawn in the sleep column as a block as long as it lasted,
// at least this tall to read and tap. Blocks that would touch are pushed down, never shortened.
const SPAN_MIN_H = 18;
const SPAN_GAP = 2;

// Each span's tap area reaches past it up to 44px in all, but never over a neighbour: close spans
// split the space between them, as event pins do, and a reach stops at a sleep block's edge (and
// is none inside one), so the sleep stays tappable around a feed drawn over it.
const SPAN_TAP = 44;

export function placeSpans(
  rows: readonly JournalEventRow[],
  sleeps: readonly { top: number; bottom: number }[] = [],
) {
  const placed: { row: JournalEventRow; top: number; height: number; up: number; down: number }[] =
    [];
  let lastBottom = -Infinity;
  for (const row of [...rows].sort((a, b) => a.minute - b.minute)) {
    const top = Math.max(y(row.minute), lastBottom + SPAN_GAP);
    const height = Math.max(SPAN_MIN_H, y(row.endMinute ?? row.minute) - y(row.minute));
    const reach = Math.max(0, (SPAN_TAP - height) / 2);
    const up = Math.min(reach, (top - lastBottom) / 2);
    const before = placed[placed.length - 1];
    if (before) before.down = Math.min(before.down, up);
    placed.push({ row, top, height, up, down: reach });
    lastBottom = top + height;
  }
  for (const span of placed) {
    const bottom = span.top + span.height;
    for (const sleep of sleeps) {
      if (sleep.bottom <= span.top) span.up = Math.min(span.up, span.top - sleep.bottom);
      else if (sleep.top >= bottom) span.down = Math.min(span.down, sleep.top - bottom);
      else {
        if (sleep.top < span.top) span.up = 0;
        if (sleep.bottom > bottom) span.down = 0;
      }
    }
  }
  return placed;
}

function journalTitle(day: Date, now: Date, locale: Locale): { title: string; today: boolean } {
  const line = dateLine(day, now, locale);
  const todayLabel = t(locale, "date.today");
  if (isSameDay(day, now) && line.startsWith(`${todayLabel},`)) {
    return { title: line.slice(todayLabel.length + 1).trim(), today: true };
  }
  return { title: line, today: false };
}

export function DayScreen({
  day,
  onEdit,
  onOpenLogger,
  onAvatar,
  onSelectDay,
  onQuickLog,
  viewSwitch,
}: DayScreenProps) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  // The journal only changes when the log, the day or the minute does, not on every tick.
  // It is read at the moment of the change, not the minute's start, so a sleep or timer begun
  // seconds ago is already in the list instead of waiting for the next minute.
  const activeKey = dayKey(day);
  const minute = Math.floor(now / 60_000);
  const journal = useMemo(
    () => dayJournal(store.entries, parseDayKey(activeKey), new Date(now)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` is read when the log, the day or the minute changes
    [store.entries, activeKey, minute],
  );
  const state = nowState(store.entries, nowDate);
  const [chooserOpen, setChooserOpen] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const openedOn = useRef<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<HTMLDivElement>(null);
  const weekRef = useSideScroll(journal.week.length);

  // The add sheet is a modal: focus stays inside it and goes back to the + that opened it,
  // and Escape closes it.
  useModalFocus(sheetRef, chooserOpen, fabRef);
  useEffect(() => {
    if (!chooserOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChooserOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chooserOpen]);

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

  // The day strip scrolls sideways. A day the parent taps is already in view, so the strip stays
  // put; it only moves, by the least it takes, when the selected day is (partly) out of view,
  // as when Dia opens on today at the far end.
  // It runs before paint, so the first frame is already at the right place, and again when the
  // shell is resized (chips are a share of the strip's width, so the end moves).
  useLayoutEffect(() => {
    const reveal = () => {
      const strip = weekRef.current;
      const chip = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!strip || !chip) return;
      const edge = 16;
      const left = chip.offsetLeft - edge;
      const right = chip.offsetLeft + chip.offsetWidth + edge;
      if (left < strip.scrollLeft) strip.scrollLeft = left;
      else if (right > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = right - strip.clientWidth;
      }
    };
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [activeKey, weekRef]);

  const weekday = locale === "pt" ? PT_WEEKDAY : EN_WEEKDAY;
  const maxWeekSleep = Math.max(...journal.week.map((item) => item.sleepMs), 0);
  const initial = babyInitial(store.baby.name);
  const trackHeight = y(1440);
  const heading = journalTitle(day, nowDate, locale);
  const trimmedName = store.baby.name.trim();

  function sleepBlockLabel(block: (typeof journal.sleepBlocks)[number]): string {
    const entry = store.entries.find((item) => item.id === block.id);
    if (entry?.kind === "sleep") return sleepEntryTitle(block.open, entry.startedAt, locale);
    return block.label === "soneca" ? t(locale, "journal.nap") : t(locale, "journal.night");
  }

  // The block draws as little as its height allows; this name always carries all of it.
  function sleepAriaName(block: (typeof journal.sleepBlocks)[number]): string {
    const label = sleepBlockLabel(block);
    const start = new Date(block.startMs);
    const end = new Date(block.endMs);
    const spanMs = block.endMs - block.startMs;
    const span = spanMs > 0 ? `, ${formatSummaryDuration(spanMs)}` : "";
    if (block.open) {
      return `${label}, ${formatClock(start)}, ${t(locale, "timer.inProgress")}${span}`;
    }
    return `${label}, ${formatClock(start)} – ${formatClock(end)}${span}`;
  }

  function openKind(kind: ActivityKind) {
    onOpenLogger({ kind, editId: null });
    setChooserOpen(false);
  }

  // Timed events go in the left column with the sleeps; instants stay on the right.
  const placedSpans = placeSpans(
    journal.eventRows.filter((row) => row.endMs !== null),
    journal.sleepBlocks.map((block) => {
      const top = y(block.startMinute);
      return { top, bottom: top + Math.max(16, y(block.endMinute) - top) };
    }),
  );
  const placedEvents = placeEvents(journal.eventRows.filter((row) => row.endMs === null));

  function rowTitle(row: JournalEventRow): string {
    return eventRowTitle(
      store.entries.find((item) => item.id === row.id),
      row.kind,
      row.typeId,
      locale,
      store.eventTypes,
    );
  }

  function rowIcon(row: JournalEventRow): EventIcon {
    return row.kind === "custom"
      ? (store.eventTypes.find((type) => type.id === row.typeId)?.icon ?? "star")
      : "star";
  }

  function rowColor(row: JournalEventRow): string {
    return row.kind === "custom"
      ? colorClass(store.eventTypes.find((type) => type.id === row.typeId))
      : "";
  }

  // The block is narrow and its heart already says feed, so a feed shows only the side it ended
  // on; the accessible name keeps the whole title.
  function spanFace(row: JournalEventRow, title: string): string {
    const entry = store.entries.find((item) => item.id === row.id);
    if (entry?.kind !== "breast") return title;
    const side = entry.runs[entry.runs.length - 1]?.side;
    return side ? sideLetter(side, locale) : title;
  }

  // A feed counts its sides, so a pause is left out, as in the day's total, and only the part of
  // each side inside the block: a feed past midnight is cut at the day's end like its clocks.
  // A timer runs straight.
  function spanMs(row: JournalEventRow): number {
    const entry = store.entries.find((item) => item.id === row.id);
    const endMs = row.endMs ?? row.atMs;
    if (entry?.kind === "breast") {
      let total = 0;
      for (const run of entry.runs) {
        const runStart = Math.max(Date.parse(run.startedAt), row.atMs);
        const runEnd = Math.min(run.endedAt ? Date.parse(run.endedAt) : now, endMs);
        total += Math.max(0, runEnd - runStart);
      }
      return total;
    }
    return Math.max(0, (row.endMs ?? row.atMs) - row.atMs);
  }

  // The live sessions belong to today. On another day they would sit above that day's
  // blocks, and Acordou / Terminar would still end today's entry.
  const showLive = isSameDay(day, nowDate);
  type Live = {
    kind: "sleeping" | "feeding";
    elapsed: string;
    since: string;
    label: string;
    action: QuickAction;
    title: string;
  };
  const lives: Live[] = [];
  if (showLive && state.kind === "feeding") {
    lives.push({
      kind: "feeding",
      elapsed: formatDuration(state.elapsedMs, locale),
      since: formatClock(new Date(state.since)),
      label: t(locale, "action.end"),
      action: { type: "end-feed" },
      title: t(locale, "state.feeding"),
    });
    if (state.sleepingSince) {
      const sleepingSince = Date.parse(state.sleepingSince);
      // Same open sleep as the sleep-only card, so a pause stays out of this length too.
      const sleep = store.entries.find(
        (entry): entry is SleepEntry =>
          entry.kind === "sleep" &&
          entry.endedAt === null &&
          entry.startedAt === state.sleepingSince,
      );
      lives.push({
        kind: "sleeping",
        elapsed: formatDuration(
          sleep ? sleepActiveMs(sleep, nowDate) : Math.max(0, nowDate.getTime() - sleepingSince),
          locale,
        ),
        since: formatClock(new Date(state.sleepingSince)),
        label: t(locale, "action.woke"),
        action: { type: "stop-sleep" },
        title: t(locale, "state.sleeping"),
      });
    }
  } else if (showLive && state.kind === "sleeping") {
    lives.push({
      kind: "sleeping",
      elapsed: formatDuration(state.elapsedMs, locale),
      since: formatClock(new Date(state.since)),
      label: t(locale, "action.woke"),
      action: { type: "stop-sleep" },
      title: t(locale, "state.sleeping"),
    });
  }

  return (
    <div className={`sky-journal${chooserOpen ? " is-open-sheet" : ""}`}>
      <header className="sky-b-head">
        <h1>
          {heading.title}
          {heading.today ? <span className="sky-b-today">{t(locale, "date.today")}</span> : null}
        </h1>
        <div className="sky-b-tools">
          {viewSwitch}
          <button
            type="button"
            className="sky-b-av"
            aria-label={trimmedName || t(locale, "nav.account")}
            onClick={onAvatar}
          >
            {initial ?? "·"}
          </button>
        </div>
      </header>

      <div className="sky-b-week" ref={weekRef} role="group" aria-label={t(locale, "day.strip")}>
        {journal.week.map((weekDay) => {
          const d = parseDayKey(weekDay.key);
          const pressed = weekDay.key === activeKey;
          const bar =
            maxWeekSleep > 0 ? Math.min(72, Math.round((weekDay.sleepMs / maxWeekSleep) * 72)) : 0;
          // Days repeat across months, so the 1st (and the oldest day) carry the month instead of
          // the weekday; every chip is named with its full date.
          const monthStart = d.getDate() === 1 || weekDay.key === journal.week[0].key;
          return (
            <button
              key={weekDay.key}
              type="button"
              aria-pressed={pressed}
              aria-label={fullDateLabel(d, locale)}
              className={pressed ? "sky-b-day is-on" : "sky-b-day"}
              onClick={() => onSelectDay(weekDay.key)}
            >
              <small>{monthStart ? monthLabel(d, locale) : weekday[d.getDay()]}</small>
              <b>{d.getDate()}</b>
              {weekDay.sleepMs > 0 ? <i style={{ width: `${bar}%` }} aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      <section className="sky-sum">
        <div className="sky-k-sleep">
          <b>{formatSummaryDuration(journal.totals.sleepMs)}</b>
          <span>
            <i className="sky-dot" aria-hidden="true" />
            {sleepCountLine(locale, journal.totals.sleepCount)}
          </span>
        </div>
        <div className="sky-k-breast">
          <b>{journal.totals.feedCount}</b>
          <span>
            <i className="sky-dot" aria-hidden="true" />
            {formatSummaryDuration(journal.totals.feedMs)}{" "}
            {feedNoun(locale, journal.totals.feedCount)}
          </span>
        </div>
        <div className="sky-k-diaper">
          <b>{journal.totals.diaperCount}</b>
          <span>
            <i className="sky-dot" aria-hidden="true" />
            {t(locale, "summary.diapers")}
          </span>
        </div>
      </section>

      {lives.map((live) => (
        <div
          key={live.kind}
          className={`sky-live ${live.kind === "feeding" ? "sky-k-breast" : "sky-k-sleep"}`}
        >
          <span className="sky-live-ic">
            <ActivityGlyph kind={live.kind === "feeding" ? "breast" : "sleep"} size="row" />
          </span>
          <div className="sky-live-copy">
            <b>
              {live.title} · {live.elapsed}
            </b>
            <small>
              {t(locale, "state.since")} {live.since}
            </small>
          </div>
          <LogButton glyph="stop" running onClick={() => onQuickLog(live.action)}>
            {live.label}
          </LogButton>
        </div>
      ))}

      <div className="sky-tl" ref={tlRef}>
        <div className="sky-canvas" style={{ height: trackHeight }} data-testid="sky-track">
          {Array.from({ length: 25 }, (_, hour) => (
            <div key={hour}>
              <div className="sky-hour" style={{ top: y(hour * 60) }}>
                {String(hour).padStart(2, "0")}
              </div>
              <div className="sky-rule" style={{ top: y(hour * 60) }} />
            </div>
          ))}
          <div className="sky-axis" />
          {journal.now ? (
            <div
              className="sky-future"
              style={{
                top: y(journal.now.minute),
                height: Math.max(0, trackHeight - y(journal.now.minute)),
              }}
            />
          ) : null}

          {journal.awakeGaps.map((gap, index) => {
            const gapMs = gap.endMs - gap.startMs;
            const top = y(gap.startMinute) + 4;
            const height = Math.max(18, y(gap.endMinute) - top - 4);
            const classes = ["sky-wake"];
            if (gap.toNow) classes.push("is-live");
            if (awakeGapIsShort(height, gapMs)) classes.push("is-short");
            return (
              <div
                key={`gap-${index}`}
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
          })}

          {journal.sleepBlocks.map((block) => {
            const top = y(block.startMinute);
            const height = Math.max(16, y(block.endMinute) - top);
            const start = new Date(block.startMs);
            const end = new Date(block.endMs);
            const spanMs = block.endMs - block.startMs;
            const short = height < 40;
            // Name and duration take a line each; the times need a third, so they only show
            // where the block has the room. They stay in the accessible name either way.
            const roomy = height >= SLEEP_THREE_LINES_PX;
            return (
              <button
                key={block.id}
                type="button"
                data-entry-id={block.id}
                className={[
                  "sky-sleep",
                  "sky-k-sleep",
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
                aria-label={sleepAriaName(block)}
                onClick={() => onEdit(block.id)}
              >
                <b>
                  <span className="sky-sleep-name">{sleepBlockLabel(block)}</span>
                  {short && spanMs > 0 ? <span aria-hidden="true">·</span> : null}
                  {spanMs > 0 ? (
                    <span className="sky-sleep-dur">{formatSummaryDuration(spanMs)}</span>
                  ) : null}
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
          })}

          {placedSpans.map(({ row, top, height, up, down }) => {
            const start = new Date(row.atMs);
            const end = new Date(row.endMs ?? row.atMs);
            const title = rowTitle(row);
            const length = spanMs(row);
            const lengthLabel = length >= 60_000 ? formatSummaryDuration(length) : "";
            const roomy = height >= SLEEP_THREE_LINES_PX;
            const span = lengthLabel ? `, ${lengthLabel}` : "";
            const name = row.open
              ? `${title}, ${formatClock(start)}, ${t(locale, "timer.inProgress")}${span}`
              : `${title}, ${formatClock(start)} – ${formatClock(end)}${span}`;
            return (
              <button
                key={row.id}
                type="button"
                data-entry-id={row.id}
                className={[
                  "sky-span",
                  `sky-k-${row.kind}${rowColor(row)}`,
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
                aria-label={name}
                onClick={() => onEdit(row.id)}
              >
                <b>
                  <span className="sky-span-ic" aria-hidden="true">
                    {row.kind === "custom" ? (
                      <ActivityGlyph kind="custom" icon={rowIcon(row)} size="row" />
                    ) : (
                      <ActivityGlyph kind={row.kind} size="row" />
                    )}
                  </span>
                  <span className="sky-span-name">{spanFace(row, title)}</span>
                  {lengthLabel ? <span className="sky-span-dur">{lengthLabel}</span> : null}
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
          })}

          {placedEvents.map(({ row, pin, top, up, down }) => {
            const at = new Date(row.atMs);
            const icon = rowIcon(row);
            const color = rowColor(row);
            const title = rowTitle(row);
            return (
              <div key={row.id}>
                <span
                  className={`sky-pin sky-k-${row.kind}${color}`}
                  style={{ top: pin }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  data-entry-id={row.id}
                  className={`sky-ev sky-k-${row.kind}${color}${row.open ? " is-open" : ""}`}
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
                  <span className="sky-ev-ic">
                    {row.kind === "custom" ? (
                      <ActivityGlyph kind="custom" icon={icon} size="row" />
                    ) : (
                      <ActivityGlyph kind={row.kind} size="row" />
                    )}
                  </span>
                  <span className="sky-ev-txt">{title}</span>
                </button>
              </div>
            );
          })}

          {journal.now ? (
            <div className="sky-now" style={{ top: y(journal.now.minute) }}>
              <span>{formatClock(nowDate)}</span>
            </div>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        ref={fabRef}
        className="sky-fab"
        aria-label={t(locale, "journal.add")}
        aria-expanded={chooserOpen}
        onClick={() => setChooserOpen((open) => !open)}
      >
        <svg viewBox="0 0 24 24" className="sky-fab-icon" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {chooserOpen ? (
        <>
          <div
            className="sky-sheet-bg"
            data-modal-scrim
            onClick={() => setChooserOpen(false)}
          />
          <div
            className="sky-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t(locale, "journal.add")}
            ref={sheetRef}
          >
            <div className="sky-grab" />
            <h2>{t(locale, "journal.add")}</h2>
            <div className="sky-qgrid" lang={locale}>
              {(["sleep", "breast", "diaper", "medicine", "health"] as const).map((kind) => {
                const label =
                  kind === "sleep" || kind === "breast"
                    ? registerOrbLabel(locale, kind)
                    : registerTitleLabel(locale, kind);
                return (
                  <LogButton
                    key={kind}
                    className={`sky-qcard sky-k-${kind}`}
                    aria-label={label}
                    data-action={`open-form-${kind}`}
                    onClick={() => openKind(kind)}
                  >
                    <span className="sky-qcard-ic">
                      <ActivityGlyph kind={kind} size="row" />
                    </span>
                    <span>{label}</span>
                  </LogButton>
                );
              })}
              {store.eventTypes.map((type) => (
                <LogButton
                  key={type.id}
                  className={`sky-qcard sky-k-custom${colorClass(type)}`}
                  onClick={() => {
                    onOpenLogger({ kind: "custom", typeId: type.id, editId: null });
                    setChooserOpen(false);
                  }}
                >
                  <span className="sky-qcard-ic">
                    <ActivityGlyph kind="custom" icon={type.icon} size="row" />
                  </span>
                  <span>{type.name}</span>
                </LogButton>
              ))}
              <LogButton
                className="sky-qcard sky-k-custom"
                onClick={() => {
                  onOpenLogger({ kind: "new-type" });
                  setChooserOpen(false);
                }}
              >
                <span className="sky-qcard-ic">
                  <ActivityGlyph kind="custom" icon="star" size="row" />
                </span>
                <span>{t(locale, "sky.newType")}</span>
              </LogButton>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
