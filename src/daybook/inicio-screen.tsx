"use client";

import type { ReactNode } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Moon, Plus, Sun } from "lucide-react";
import { startOfDay } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { babyInitial } from "./baby-initial.ts";
import { dayJournal, sleepShareMs } from "./journal-layout.ts";
import type { JournalEventKind } from "./journal-layout.ts";
import { eventRowTitle, sleepEntryTitle } from "./event-title.ts";
import { sideLetter, t } from "./i18n.ts";
import { activeSide, openBreast, openSleep, sideTotals, sleepActiveMs } from "./log.ts";
import { nowState, type NowState } from "./now-state.ts";
import { nextBreastSide } from "./next-side.ts";
import { readNowCardHidden, writeNowCardHidden } from "./now-card-pref.ts";
import { latestMedicineAtOrBefore, type QuickAction } from "./quick-log.ts";
import type { LoggerTarget } from "./sky-logger.ts";
import { SunPath, sunAnchor } from "./sun-path.tsx";
import {
  ageParts,
  formatAgo,
  formatClock,
  formatDuration,
  formatLiveDuration,
  formatSummaryDuration,
} from "./time.ts";
import { useDaybook } from "./store.tsx";
import type { ActivityKind, DaybookEntry, Locale } from "./types.ts";
import { ageLineLong, homeRows, medicineValueLabel } from "./view.ts";
import { awakeBeforeSleepMs, wakeWindowHint, type WakeWindowHint } from "./wake-window.ts";

// The panels that open under the orb row. Sono and Mamada only while the card is folded.
type QuickPanel = "sleep" | "breast" | "diaper" | "medicine" | `custom:${string}`;

type InicioScreenProps = {
  onSeeDay: () => void;
  onOpenLogger: (target: LoggerTarget) => void;
  onQuickLog: (action: QuickAction) => void;
  onEdit: (id: string) => void;
  onAvatar: () => void;
};

const STARS = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: 48 }, (_, id) => ({
    id,
    left: `${(rnd() * 100).toFixed(1)}%`,
    top: `${(rnd() * 100).toFixed(1)}%`,
    opacity: Number((0.25 + rnd() * 0.6).toFixed(2)),
    scale: Number((0.6 + rnd() * 0.9).toFixed(2)),
  }));
})();

function primaryQuickAction(state: NowState): {
  labelKey: "orb.sleep" | "action.woke" | "action.end";
  action: QuickAction;
} {
  if (state.kind === "feeding") {
    return { labelKey: "action.end", action: { type: "end-feed" } };
  }
  if (state.kind === "sleeping") {
    return { labelKey: "action.woke", action: { type: "stop-sleep" } };
  }
  return { labelKey: "orb.sleep", action: { type: "start-sleep" } };
}

function stateHeading(state: NowState, locale: Locale): string {
  if (state.kind === "neutral") return t(locale, "state.neutral");
  if (state.kind === "awake") return t(locale, "state.awake");
  if (state.kind === "sleeping") return t(locale, "state.sleeping");
  let heading = t(locale, "state.feeding");
  if (!state.paused && state.side) {
    heading = `${heading} ${sideLetter(state.side, locale)}`;
  }
  return heading;
}

function stateKicker(state: NowState, locale: Locale): string {
  if (state.kind === "awake") return t(locale, "journal.awakeFor");
  return stateHeading(state, locale);
}

function ageMonthsPhrase(birthDate: string, now: Date, locale: Locale): string {
  const parts = ageParts(birthDate, now);
  if (!parts) return "";
  return t(locale, "age.monthsPhrase").replace("{n}", String(parts.months));
}

function hintText(
  hint: ReturnType<typeof wakeWindowHint>,
  birthDate: string | null,
  now: Date,
  locale: Locale,
): string | null {
  if (hint.kind !== "hint") return null;
  const age = birthDate ? ageMonthsPhrase(birthDate, now, locale) : "";
  const min = formatSummaryDuration(hint.bandMinMs);
  const max = formatSummaryDuration(hint.bandMaxMs);
  return t(locale, "hint.wakeAtAge")
    .replace("{age}", age)
    .replace("{min}", min)
    .replace("{max}", max);
}

// Where time awake sits against the typical band. The sentence beside it names the age and the
// range; the gauge says the same in a picture, and its label names the band. It never names a
// clock time or counts down.
const GAUGE_KEY = {
  before: "hint.gaugeBefore",
  inside: "hint.gaugeInside",
  after: "hint.gaugeAfter",
} as const;

function gaugeDescription(
  hint: Extract<WakeWindowHint, { kind: "hint" }>,
  locale: Locale,
): string {
  return t(locale, GAUGE_KEY[hint.place])
    .replace("{elapsed}", formatSummaryDuration(hint.elapsedMs))
    .replace("{min}", formatSummaryDuration(hint.bandMinMs))
    .replace("{max}", formatSummaryDuration(hint.bandMaxMs));
}

function WakeGauge({
  hint,
  locale,
}: {
  hint: Extract<WakeWindowHint, { kind: "hint" }>;
  locale: Locale;
}) {
  const scaleMax = Math.max(hint.bandMaxMs * 1.4, hint.elapsedMs * 1.05);
  const pct = (ms: number) => `${Math.min(100, (ms / scaleMax) * 100)}%`;
  const bandMiddle = (hint.bandMinMs + hint.bandMaxMs) / 2;
  return (
    <div
      className="sky-gauge"
      role="img"
      aria-label={gaugeDescription(hint, locale)}
      data-place={hint.place}
      data-testid="sky-gauge"
    >
      <i
        className="sky-gauge-band"
        style={{ left: pct(hint.bandMinMs), width: `calc(${pct(hint.bandMaxMs)} - ${pct(hint.bandMinMs)})` }}
      />
      <i className="sky-gauge-fill" style={{ width: pct(hint.elapsedMs) }} />
      <b className="sky-gauge-mark" style={{ left: pct(hint.elapsedMs) }} />
      <span
        className="sky-gauge-lbl"
        style={{ left: `clamp(1.6rem, ${pct(bandMiddle)}, calc(100% - 1.6rem))` }}
      >
        {t(locale, "hint.typical")}
      </span>
    </div>
  );
}

function StateActionIcon({
  labelKey,
}: {
  labelKey: "orb.sleep" | "action.woke" | "action.end";
}) {
  if (labelKey === "action.end") return null;
  const Icon = labelKey === "action.woke" ? Sun : Moon;
  return <Icon aria-hidden="true" size={18} strokeWidth={2.25} />;
}

// A running row counts seconds, like the old list; the big number above stays in minutes.
// Today's list runs down to the dock; the page scrolls when it is longer than the screen.
const RECENT_ROWS = 6;

function recentValueLabel(
  entry: DaybookEntry | undefined,
  rowValue: string,
  now: Date,
  locale: Locale,
): string {
  if (!entry) return rowValue;
  if (entry.kind === "sleep" && entry.endedAt === null) {
    return formatDuration(sleepActiveMs(entry, now), locale);
  }
  if (entry.kind === "breast" && entry.endedAt === null) {
    const side = activeSide(entry);
    if (side) {
      const totals = sideTotals(entry, now);
      return formatDuration(totals[side], locale);
    }
    return "";
  }
  if (entry.kind === "custom" && entry.mode === "timer" && entry.endedAt === null) {
    return formatDuration(Math.max(0, now.getTime() - Date.parse(entry.startedAt)), locale);
  }
  if (entry.kind === "breast") {
    // The title already names the side; the mock shows only the time.
    const totals = sideTotals(entry, now);
    return formatSummaryDuration(totals.left + totals.right);
  }
  return rowValue;
}

// The orb row scrolls sideways. A mouse wheel moves it too, and data-more-start /
// data-more-end mark the edges that hide orbs so the CSS can fade them.
function useSideScroll(itemCount: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const mark = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.toggleAttribute("data-more-start", row.scrollLeft > 1);
      row.toggleAttribute("data-more-end", row.scrollLeft < max - 1);
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 0) return;
      // At either end, let the page scroll instead.
      if (event.deltaY < 0 ? row.scrollLeft <= 0 : row.scrollLeft >= max - 1) return;
      event.preventDefault();
      const step = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + step));
    };
    mark();
    row.addEventListener("scroll", mark, { passive: true });
    row.addEventListener("wheel", onWheel, { passive: false });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mark);
    observer?.observe(row);
    return () => {
      row.removeEventListener("scroll", mark);
      row.removeEventListener("wheel", onWheel);
      observer?.disconnect();
    };
  }, [itemCount]);
  return ref;
}

function LiveDuration({ ms }: { ms: number }) {
  const parts = formatLiveDuration(ms).split(/(\d+)/);
  return (
    <b className="sky-live-num">
      {parts.map((part, index) =>
        /^\d+$/.test(part) ? <span key={index}>{part}</span> : <small key={index}>{part}</small>,
      )}
    </b>
  );
}

export function InicioScreen({
  onSeeDay,
  onOpenLogger,
  onQuickLog,
  onEdit,
  onAvatar,
}: InicioScreenProps) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const today = startOfDay(nowDate);
  // The journal only changes when the log or the minute does, not on every one-second tick.
  // It is read at the moment of the change, not the minute's start: a sleep begun seconds
  // ago has no length yet at the minute's start and would stay out of the list until the next.
  const minute = Math.floor(now / 60_000);
  const journal = useMemo(() => {
    const at = new Date(now);
    return dayJournal(store.entries, startOfDay(at), at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` is read when the log or the minute changes
  }, [store.entries, minute]);
  const state = nowState(store.entries, nowDate);
  const hint = wakeWindowHint(store.entries, store.baby.birthDate, nowDate);
  const nextSide = nextBreastSide(store.entries) ?? "left";
  const trimmedName = store.baby.name.trim();
  const initial = babyInitial(store.baby.name);
  const primary = primaryQuickAction(state);
  const hintCopy = hintText(hint, store.baby.birthDate, nowDate, locale);
  // The meta line is left out when it would be empty, so it does not keep its top margin.
  const showSince = state.kind !== "neutral";
  const showLastFeed = state.sinceLastFeedMs !== null && state.kind !== "feeding";
  const sleepPanelId = useId();
  const breastPanelId = useId();
  const customPanelId = useId();
  const diaperPanelId = useId();
  const medicinePanelId = useId();
  // One panel under the orb row at a time: opening one closes the others.
  const [openPanel, setOpenPanel] = useState<QuickPanel | null>(null);
  const sleepOpen = openPanel === "sleep";
  const breastOpen = openPanel === "breast";
  const diaperOpen = openPanel === "diaper";
  const medicineOpen = openPanel === "medicine";
  // Início is only drawn on the phone, after the log is read, so this can read storage at once.
  const [cardHidden, setCardHidden] = useState(() =>
    readNowCardHidden(typeof window === "undefined" ? undefined : window.localStorage),
  );
  const medicineSubmitting = useRef(false);
  const quickRow = useSideScroll(store.eventTypes.length);
  const priorMedicine = latestMedicineAtOrBefore(store, nowDate);

  useEffect(() => {
    if (openPanel === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPanel]);

  function setCard(hidden: boolean) {
    setCardHidden(hidden);
    writeNowCardHidden(typeof window === "undefined" ? undefined : window.localStorage, hidden);
    // The Sono and Mamada orbs leave with the fold, and their panels with them.
    if (!hidden) setOpenPanel((open) => (open === "sleep" || open === "breast" ? null : open));
  }

  function togglePanel(panel: QuickPanel) {
    setOpenPanel((open) => (open === panel ? null : panel));
  }

  // An instant panel's action logs and folds the panel away, as Fralda's buttons do.
  function logFromPanel(action: QuickAction) {
    setOpenPanel(null);
    onQuickLog(action);
  }

  // A timer's panel stays open: what it offers next (stop, switch side) is right there.
  function timerFromPanel(action: QuickAction) {
    onQuickLog(action);
  }

  function openLoggerFromPanel(target: LoggerTarget) {
    setOpenPanel(null);
    onOpenLogger(target);
  }

  function logDiaper(condition: "wet" | "dirty" | "both") {
    logFromPanel({ type: "diaper", condition });
  }

  function toggleMedicinePanel() {
    if (!priorMedicine) {
      onQuickLog({ type: "medicine" });
      return;
    }
    if (!medicineOpen) medicineSubmitting.current = false;
    togglePanel("medicine");
  }

  function logMedicineRepeat() {
    if (medicineSubmitting.current) return;
    medicineSubmitting.current = true;
    logFromPanel({ type: "medicine" });
  }

  const runningSleepId = openSleep(store)?.id ?? null;
  const customTypeId = openPanel?.startsWith("custom:") ? openPanel.slice("custom:".length) : null;
  const customType = store.eventTypes.find((type) => type.id === customTypeId && type.timed) ?? null;
  const runningCustom = (typeId: string) =>
    store.entries.find(
      (entry) =>
        entry.kind === "custom" &&
        entry.mode === "timer" &&
        entry.typeId === typeId &&
        entry.endedAt === null,
    ) ?? null;
  const customRunning = customType ? runningCustom(customType.id) : null;

  const rowValues = new Map(
    homeRows(store.entries, today, nowDate, locale, store.eventTypes).map((row) => [
      row.id,
      row.valueLabel,
    ]),
  );

  const recent = (() => {
    const items: {
      id: string;
      minute: number;
      at: Date;
      title: string;
      kind: JournalEventKind | "sleep";
      glyph: ReactNode;
      value: string;
      // The quick action that ends this row, for a timer that is still running.
      stop: { action: QuickAction; label: string } | null;
    }[] = [];
    const runningFeedId = openBreast(store)?.id ?? null;
    for (const block of journal.sleepBlocks) {
      const entry = store.entries.find((item) => item.id === block.id);
      // A night that began yesterday is clipped to midnight in the journal. The row
      // keeps its real start and, like Dia, counts only the part that falls today.
      const carriedOver =
        entry?.kind === "sleep" && Date.parse(entry.startedAt) < today.getTime();
      // The slice leaves out today's share of the pause, and a running one counts seconds.
      const shareMs =
        carriedOver && entry?.kind === "sleep" ? sleepShareMs(entry, today, nowDate) : 0;
      items.push({
        id: block.id,
        minute: block.startMinute,
        at:
          carriedOver && entry
            ? new Date(entry.startedAt)
            : new Date(today.getTime() + block.startMinute * 60_000),
        title:
          entry?.kind === "sleep"
            ? sleepEntryTitle(block.open, entry.startedAt, locale)
            : block.label === "soneca"
              ? t(locale, "journal.nap")
              : t(locale, "journal.night"),
        kind: "sleep",
        glyph: <ActivityGlyph kind="sleep" size="row" />,
        value: carriedOver
          ? block.open
            ? formatDuration(shareMs, locale)
            : formatSummaryDuration(shareMs)
          : recentValueLabel(entry, rowValues.get(block.id) ?? "", nowDate, locale),
        stop:
          block.id === runningSleepId
            ? { action: { type: "stop-sleep" }, label: t(locale, "action.woke") }
            : null,
      });
    }
    for (const row of journal.eventRows) {
      const kind = row.kind;
      const entry = store.entries.find((item) => item.id === row.id);
      const title = eventRowTitle(entry, kind, row.typeId, locale, store.eventTypes);
      items.push({
        id: row.id,
        minute: row.minute,
        at: new Date(today.getTime() + row.minute * 60_000),
        title,
        kind,
        glyph:
          kind === "custom"
            ? (() => {
                const icon = store.eventTypes.find((type) => type.id === row.typeId)?.icon ?? "star";
                return <ActivityGlyph kind="custom" icon={icon} size="row" />;
              })()
            : <ActivityGlyph kind={kind as ActivityKind} size="row" />,
        value: recentValueLabel(entry, rowValues.get(row.id) ?? "", nowDate, locale),
        stop:
          row.id === runningFeedId
            ? { action: { type: "end-feed" }, label: t(locale, "action.end") }
            : entry?.kind === "custom" && entry.mode === "timer" && entry.endedAt === null
              ? {
                  action: { type: "stop-custom", typeId: entry.typeId },
                  label: t(locale, "timer.stop"),
                }
              : null,
      });
    }
    items.sort((a, b) => b.minute - a.minute);
    return items.slice(0, RECENT_ROWS);
  })();

  const openFeed = state.kind === "feeding" ? openBreast(store) : null;
  const feedTotals = openFeed ? sideTotals(openFeed, nowDate) : null;
  const wasAwakeMs =
    state.kind === "sleeping" ? awakeBeforeSleepMs(store.entries, state.since) : null;
  const feedSide = state.kind === "feeding" ? state.side : null;
  // A sleep still open under a feed counts: the orb then wakes the baby, as the card does.
  const asleep = state.kind === "sleeping" || (state.kind === "feeding" && Boolean(state.sleepingSince));
  const lastFeedSide =
    openFeed?.runs[openFeed.runs.length - 1]?.side ?? nextSide;
  const resumeSide = feedSide ?? lastFeedSide;
  const otherFeedSide = resumeSide === "left" ? "right" : "left";

  return (
    <div className="sky-home">
      <div className="sky-stars" aria-hidden="true">
        {STARS.map((star) => (
          <i
            key={star.id}
            style={{
              left: star.left,
              top: star.top,
              opacity: star.opacity,
              transform: `scale(${star.scale})`,
            }}
          />
        ))}
      </div>

      <header className="sky-top">
        <div>
          <h1>{trimmedName || "\u00a0"}</h1>
          <small>{ageLineLong(store.baby, nowDate, locale)}</small>
        </div>
        <button
          type="button"
          className="sky-av"
          aria-label={trimmedName || t(locale, "nav.account")}
          onClick={onAvatar}
        >
          {initial ?? "·"}
        </button>
      </header>

      <div className="sky-scroll">
        <section className="sky-arc">
          <div className="sky-arc-stage">
            <SunPath journal={journal} />
            {journal.now ? <span className="sky-sun" style={sunAnchor(journal.now.minute)} /> : null}
          </div>
          <div className="sky-center">
            {/* Only the state is live: it speaks when a sleep or feed starts or stops, and the
                minutes below it change without a word. */}
            <small role="status">{stateKicker(state, locale)}</small>
            {state.kind !== "neutral" ? <LiveDuration ms={state.elapsedMs} /> : null}
            {showSince || showLastFeed ? (
              <p className="sky-center-meta">
                {showSince ? (
                  <span>
                    {t(locale, "state.since")} {formatClock(new Date(state.since))}
                  </span>
                ) : null}
                {showLastFeed ? (
                  <span>
                    {t(locale, "state.lastFeed").replace(
                      "{time}",
                      formatLiveDuration(state.sinceLastFeedMs ?? 0),
                    )}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
        </section>

        {cardHidden ? (
          <div className="sky-nowcard-peek">
            <button
              type="button"
              className="sky-nowcard-toggle is-peek"
              aria-expanded={false}
              aria-label={t(locale, "card.show")}
              data-testid="sky-card-show"
              onClick={() => setCard(false)}
            >
              <ChevronUp aria-hidden="true" size={18} strokeWidth={2.25} />
            </button>
          </div>
        ) : (
        <section className="sky-glass sky-nowcard">
          <button
            type="button"
            className="sky-nowcard-toggle"
            aria-expanded
            aria-label={t(locale, "card.hide")}
            data-testid="sky-card-hide"
            onClick={() => setCard(true)}
          >
            <ChevronDown aria-hidden="true" size={18} strokeWidth={2.25} />
          </button>
          {hint.kind === "needs-birth-date" ? (
            <button type="button" className="sky-form-link" onClick={onAvatar}>
              {t(locale, "age.setBirthDate")}
            </button>
          ) : hintCopy ? (
            <p className="sky-hint" data-testid="sky-hint">
              <Moon aria-hidden="true" size={16} strokeWidth={2} />
              <span>{hintCopy}</span>
            </p>
          ) : null}
          {hint.kind === "hint" ? <WakeGauge hint={hint} locale={locale} /> : null}
          {state.kind === "sleeping" && wasAwakeMs !== null ? (
            <p className="sky-hint" data-testid="sky-was-awake">
              <Moon aria-hidden="true" size={16} strokeWidth={2} />
              <span>
                {t(locale, "card.wasAwake").replace("{time}", formatSummaryDuration(wasAwakeMs))}
              </span>
            </p>
          ) : null}
          {state.kind === "feeding" && feedTotals ? (
            <p className="sky-hint sky-tabular" data-testid="sky-feed-sides">
              <ActivityGlyph kind="breast" size="row" />
              <span>
                {sideLetter("left", locale)} {formatSummaryDuration(feedTotals.left)} ·{" "}
                {sideLetter("right", locale)} {formatSummaryDuration(feedTotals.right)}
              </span>
            </p>
          ) : null}

          {state.kind === "feeding" ? (
            <div className="sky-acts sky-acts-3">
              {feedSide ? (
                <button
                  type="button"
                  className="sky-btn sky-btn-pri"
                  onClick={() => onQuickLog({ type: "pause-feed" })}
                >
                  {t(locale, "timer.stop")} {sideLetter(feedSide, locale)}
                </button>
              ) : (
                <button
                  type="button"
                  className="sky-btn sky-btn-pri"
                  onClick={() => onQuickLog({ type: "start-side", side: resumeSide })}
                >
                  {sideLetter(resumeSide, locale)} ▶
                </button>
              )}
              <button
                type="button"
                className="sky-btn"
                onClick={() => onQuickLog({ type: "start-side", side: otherFeedSide })}
              >
                {sideLetter(otherFeedSide, locale)} ▶
              </button>
              <button
                type="button"
                className="sky-btn"
                onClick={() => onQuickLog({ type: "end-feed" })}
              >
                {t(locale, "action.end")}
              </button>
            </div>
          ) : (
            <div className="sky-acts">
              <button
                type="button"
                className="sky-btn sky-btn-pri"
                onClick={() => onQuickLog(primary.action)}
              >
                <StateActionIcon labelKey={primary.labelKey} />
                {t(locale, primary.labelKey)}
              </button>
              <button
                type="button"
                className="sky-btn"
                onClick={() => onQuickLog({ type: "start-side", side: nextSide })}
              >
                <span className="sky-btn-copy">
                  <span>
                    {t(locale, "orb.breast")}{" "}
                    {t(locale, nextSide === "left" ? "breast.sideLeft" : "breast.sideRight")}
                  </span>
                  <small>{t(locale, "breast.next")}</small>
                </span>
              </button>
            </div>
          )}
          {state.kind === "feeding" && state.sleepingSince ? (
            <div className="sky-still-asleep" data-testid="sky-still-asleep">
              <p className="sky-hint">
                <Moon aria-hidden="true" size={16} strokeWidth={2} />
                <span>
                  {t(locale, "state.sleeping")} {t(locale, "state.since")}{" "}
                  {formatClock(new Date(state.sleepingSince))}
                </span>
              </p>
              <button
                type="button"
                className="sky-btn sky-btn-pri"
                onClick={() => onQuickLog({ type: "stop-sleep" })}
              >
                <Sun aria-hidden="true" size={18} strokeWidth={2.25} />
                {t(locale, "action.woke")}
              </button>
            </div>
          ) : null}
        </section>
        )}

        <section className="sky-quick-wrap">
          <div className="sky-quick" ref={quickRow}>
            {cardHidden ? (
              <>
                <button
                  type="button"
                  className="sky-q sky-k-sleep"
                  data-testid="sky-orb-sleep"
                  data-running={asleep ? "" : undefined}
                  aria-expanded={sleepOpen}
                  aria-controls={sleepPanelId}
                  onClick={() => togglePanel("sleep")}
                >
                  <span className="sky-q-orb">
                    <ActivityGlyph kind="sleep" size="row" />
                  </span>
                  <span className="sky-q-label">{t(locale, "orb.sleep")}</span>
                </button>
                <button
                  type="button"
                  className="sky-q sky-k-breast"
                  data-testid="sky-orb-breast"
                  data-running={state.kind === "feeding" ? "" : undefined}
                  aria-expanded={breastOpen}
                  aria-controls={breastPanelId}
                  onClick={() => togglePanel("breast")}
                >
                  <span className="sky-q-orb">
                    <ActivityGlyph kind="breast" size="row" />
                  </span>
                  <span className="sky-q-label">{t(locale, "orb.breast")}</span>
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="sky-q sky-k-diaper"
              data-testid="sky-orb-diaper"
              aria-expanded={diaperOpen}
              aria-controls={diaperPanelId}
              aria-label={t(locale, "diaper.title")}
              onClick={() => togglePanel("diaper")}
            >
              <span className="sky-q-orb">
                <ActivityGlyph kind="diaper" size="row" />
              </span>
              <span className="sky-q-label">{t(locale, "orb.diaper")}</span>
            </button>
            <button
              type="button"
              className="sky-q sky-k-medicine"
              data-testid="sky-orb-medicine"
              aria-expanded={priorMedicine ? medicineOpen : undefined}
              aria-controls={priorMedicine ? medicinePanelId : undefined}
              aria-label={t(locale, "orb.medicine")}
              onClick={toggleMedicinePanel}
            >
              <span className="sky-q-orb">
                <ActivityGlyph kind="medicine" size="row" />
              </span>
              <span className="sky-q-label">{t(locale, "orb.medicine")}</span>
            </button>
            <button
              type="button"
              className="sky-q sky-q-form sky-k-health"
              aria-haspopup="dialog"
              aria-label={t(locale, "orb.health")}
              onClick={() => onOpenLogger({ kind: "health", editId: null })}
            >
              <span className="sky-q-orb">
                <ActivityGlyph kind="health" size="row" />
              </span>
              <span className="sky-q-label">{t(locale, "orb.health")}</span>
            </button>
            {store.eventTypes.map((type) => (
              <button
                key={type.id}
                type="button"
                className={type.timed ? "sky-q sky-k-custom" : "sky-q sky-q-form sky-k-custom"}
                data-running={type.timed && runningCustom(type.id) ? "" : undefined}
                aria-haspopup={type.timed ? undefined : "dialog"}
                aria-expanded={type.timed ? customType?.id === type.id : undefined}
                aria-controls={type.timed && customType?.id === type.id ? customPanelId : undefined}
                onClick={() =>
                  type.timed
                    ? togglePanel(`custom:${type.id}`)
                    : onOpenLogger({ kind: "custom", typeId: type.id, editId: null })
                }
              >
                <span className="sky-q-orb">
                  <ActivityGlyph kind="custom" icon={type.icon} size="row" />
                </span>
                <span className="sky-q-label">{type.name}</span>
              </button>
            ))}
            <button
              type="button"
              className="sky-q sky-q-form sky-q-new sky-k-custom"
              aria-haspopup="dialog"
              onClick={() => onOpenLogger({ kind: "new-type" })}
            >
              <span className="sky-q-orb">
                <Plus aria-hidden="true" size={21} strokeWidth={2} />
              </span>
              <span className="sky-q-label">{t(locale, "sky.newType")}</span>
            </button>
          </div>

          {cardHidden && sleepOpen ? (
            <div
              id={sleepPanelId}
              className="sky-glass sky-diaper-panel"
              data-testid="sky-sleep-panel"
            >
              <button
                type="button"
                className="sky-btn sky-btn-pri sky-panel-wide"
                onClick={() => timerFromPanel({ type: asleep ? "stop-sleep" : "start-sleep" })}
              >
                <StateActionIcon labelKey={asleep ? "action.woke" : "orb.sleep"} />
                {t(locale, asleep ? "action.woke" : "action.sleep")}
              </button>
              {asleep ? (
                <button
                  type="button"
                  className="sky-form-link"
                  onClick={() => openLoggerFromPanel({ kind: "sleep", editId: runningSleepId })}
                >
                  {t(locale, "action.fullForm")}
                </button>
              ) : null}
            </div>
          ) : null}
          {customType ? (
            <div
              id={customPanelId}
              className="sky-glass sky-diaper-panel"
              data-testid="sky-custom-panel"
            >
              <button
                type="button"
                className="sky-btn sky-btn-pri sky-panel-wide"
                onClick={() =>
                  timerFromPanel(
                    customRunning
                      ? { type: "stop-custom", typeId: customType.id }
                      : { type: "start-custom", typeId: customType.id },
                  )
                }
              >
                {t(locale, customRunning ? "timer.stop" : "timer.start")}
              </button>
              {customRunning ? (
                <button
                  type="button"
                  className="sky-form-link"
                  onClick={() =>
                    openLoggerFromPanel({
                      kind: "custom",
                      typeId: customType.id,
                      editId: customRunning.id,
                    })
                  }
                >
                  {t(locale, "action.fullForm")}
                </button>
              ) : null}
            </div>
          ) : null}
          {cardHidden && breastOpen ? (
            <div
              id={breastPanelId}
              className="sky-glass sky-diaper-panel"
              data-testid="sky-breast-panel"
            >
              {state.kind === "feeding" ? (
                // Parar ends the feed, so a running side has no separate Terminar. A feed
                // left paused (from the card or the edit page) keeps Terminar to end it.
                <div className={feedSide ? "sky-diaper-acts sky-diaper-acts-2" : "sky-diaper-acts"}>
                  {feedSide ? (
                    <button
                      type="button"
                      className="sky-btn sky-btn-pri"
                      onClick={() => timerFromPanel({ type: "end-feed" })}
                    >
                      {t(locale, "timer.stop")} {sideLetter(feedSide, locale)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="sky-btn sky-btn-pri"
                      onClick={() => timerFromPanel({ type: "start-side", side: resumeSide })}
                    >
                      {sideLetter(resumeSide, locale)} ▶
                    </button>
                  )}
                  <button
                    type="button"
                    className="sky-btn"
                    onClick={() => timerFromPanel({ type: "start-side", side: otherFeedSide })}
                  >
                    {sideLetter(otherFeedSide, locale)} ▶
                  </button>
                  {feedSide ? null : (
                    <button
                      type="button"
                      className="sky-btn"
                      onClick={() => timerFromPanel({ type: "end-feed" })}
                    >
                      {t(locale, "action.end")}
                    </button>
                  )}
                </div>
              ) : (
                <div className="sky-diaper-acts sky-diaper-acts-2">
                  {(["left", "right"] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      className={side === nextSide ? "sky-btn sky-btn-pri" : "sky-btn"}
                      data-next={side === nextSide ? "" : undefined}
                      onClick={() => timerFromPanel({ type: "start-side", side })}
                    >
                      <span className="sky-btn-copy">
                        <span>
                          {t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}
                        </span>
                        {side === nextSide ? <small>{t(locale, "breast.next")}</small> : null}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="sky-form-link"
                onClick={() =>
                  openLoggerFromPanel({ kind: "breast", editId: openFeed?.id ?? null })
                }
              >
                {t(locale, "action.fullForm")}
              </button>
            </div>
          ) : null}
          {diaperOpen ? (
            <div
              id={diaperPanelId}
              className="sky-glass sky-diaper-panel"
              data-testid="sky-diaper-panel"
            >
              <div className="sky-diaper-acts">
                {(["wet", "dirty", "both"] as const).map((condition) => (
                  <button
                    key={condition}
                    type="button"
                    className="sky-btn"
                    onClick={() => logDiaper(condition)}
                  >
                    {t(locale, `diaper.${condition}`)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="sky-form-link"
                onClick={() => openLoggerFromPanel({ kind: "diaper", editId: null })}
              >
                {t(locale, "action.fullForm")}
              </button>
            </div>
          ) : null}
          {medicineOpen && priorMedicine ? (
            <div
              id={medicinePanelId}
              className="sky-glass sky-diaper-panel"
              data-testid="sky-medicine-panel"
            >
              <p className="sky-medicine-dose">
                <span>
                  {priorMedicine.name.trim()} ·{" "}
                  {medicineValueLabel(priorMedicine.amount, priorMedicine.unit, locale)}
                </span>
                <span className="sky-medicine-ago">
                  {formatAgo(Math.max(0, now - Date.parse(priorMedicine.at)), locale)}
                </span>
              </p>
              <button
                type="button"
                className="sky-btn sky-btn-pri sky-medicine-confirm"
                data-testid="sky-medicine-confirm"
                onClick={logMedicineRepeat}
              >
                {t(locale, "action.medicineAgain")
                  .replace("{name}", priorMedicine.name.trim())
                  .replace(
                    "{dose}",
                    medicineValueLabel(priorMedicine.amount, priorMedicine.unit, locale),
                  )}
              </button>
              <button
                type="button"
                className="sky-form-link"
                onClick={() => openLoggerFromPanel({ kind: "medicine", editId: null })}
              >
                {t(locale, "action.medicineOtherDose")}
              </button>
            </div>
          ) : null}
        </section>

        <section className="sky-glass sky-list">
          {recent.map((item) => (
            <div key={item.id} className={`sky-li sky-k-${item.kind}`}>
              <button type="button" className="sky-li-open" onClick={() => onEdit(item.id)}>
                <span className="sky-li-ic">{item.glyph}</span>
                <span className="sky-li-grow">
                  {item.title}
                  <small className="sky-tabular">{formatClock(item.at)}</small>
                </span>
                {item.value ? <span className="sky-li-val">{item.value}</span> : null}
              </button>
              {item.stop ? (
                <button
                  type="button"
                  className="sky-li-stop"
                  data-action="stop-timer"
                  aria-label={item.stop.label}
                  onClick={() => item.stop && onQuickLog(item.stop.action)}
                >
                  <span className="sky-ed-stop-mark" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
          <button type="button" className="sky-more" onClick={onSeeDay}>
            {t(locale, "day.seeAll")}
          </button>
        </section>
      </div>
    </div>
  );
}
