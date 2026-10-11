"use client";

import type { ReactNode } from "react";
import { startOfDay } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { babyInitial } from "./baby-initial.ts";
import { dayJournal } from "./journal-layout.ts";
import type { JournalEventKind } from "./journal-layout.ts";
import { sideLetter, t } from "./i18n.ts";
import { nowState, type NowState } from "./now-state.ts";
import { nextBreastSide } from "./next-side.ts";
import type { QuickAction } from "./quick-log.ts";
import type { LoggerTarget } from "./sky-logger.ts";
import { SunPath, sunAnchor } from "./sun-path.tsx";
import { formatClock, formatDuration, formatSummaryDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";
import type { ActivityKind, EventType, Locale } from "./types.ts";
import { ageLine } from "./view.ts";
import { wakeWindowHint } from "./wake-window.ts";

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

function eventTitle(
  kind: JournalEventKind,
  typeId: string | undefined,
  locale: Locale,
  eventTypes: readonly EventType[],
): string {
  if (kind === "breast") return t(locale, "breast.title");
  if (kind === "diaper") return t(locale, "diaper.title");
  if (kind === "medicine") return t(locale, "medicine.title");
  if (kind === "health") return t(locale, "health.title");
  const custom = eventTypes.find((item) => item.id === typeId);
  return custom?.name ?? t(locale, "eventType.add");
}

function primaryQuickAction(state: NowState): {
  labelKey: "action.sleep" | "action.woke" | "action.end";
  action: QuickAction;
} {
  if (state.kind === "feeding") {
    return { labelKey: "action.end", action: { type: "end-feed" } };
  }
  if (state.kind === "sleeping") {
    return { labelKey: "action.woke", action: { type: "stop-sleep" } };
  }
  return { labelKey: "action.sleep", action: { type: "start-sleep" } };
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

function statusAriaLabel(state: NowState, locale: Locale): string {
  const word = stateHeading(state, locale);
  if (state.kind === "neutral") return word;
  return `${word}, ${formatDuration(state.elapsedMs, locale)}`;
}

function hintText(hint: ReturnType<typeof wakeWindowHint>, locale: Locale): string | null {
  if (hint.kind === "hint") {
    const typical = t(locale, "hint.typical");
    const min = formatSummaryDuration(hint.bandMinMs);
    const max = formatSummaryDuration(hint.bandMaxMs);
    return `${min} – ${max} ${typical}`;
  }
  return null;
}

function LiveDuration({ ms }: { ms: number }) {
  const parts = formatSummaryDuration(ms).split(/(\d+)/);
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
  const journal = dayJournal(store.entries, today, nowDate);
  const state = nowState(store.entries, nowDate);
  const hint = wakeWindowHint(store.entries, store.baby.birthDate, nowDate);
  const nextSide = nextBreastSide(store.entries);
  const trimmedName = store.baby.name.trim();
  const initial = babyInitial(store.baby.name);
  const primary = primaryQuickAction(state);
  const hintCopy = hintText(hint, locale);

  const recent = (() => {
    const items: {
      id: string;
      minute: number;
      title: string;
      kind: JournalEventKind | "sleep";
      glyph: ReactNode;
    }[] = [];
    for (const block of journal.sleepBlocks) {
      items.push({
        id: block.id,
        minute: block.startMinute,
        title: block.label === "soneca" ? t(locale, "journal.nap") : t(locale, "journal.night"),
        kind: "sleep",
        glyph: <ActivityGlyph kind="sleep" size="row" />,
      });
    }
    for (const row of journal.eventRows) {
      const kind = row.kind;
      items.push({
        id: row.id,
        minute: row.minute,
        title: eventTitle(kind, row.typeId, locale, store.eventTypes),
        kind,
        glyph:
          kind === "custom"
            ? (() => {
                const icon = store.eventTypes.find((type) => type.id === row.typeId)?.icon ?? "star";
                return <ActivityGlyph kind="custom" icon={icon} size="row" />;
              })()
            : <ActivityGlyph kind={kind as ActivityKind} size="row" />,
      });
    }
    items.sort((a, b) => b.minute - a.minute);
    return items.slice(0, 3);
  })();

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
          <small>{ageLine(store.baby, nowDate, locale)}</small>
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
          <div className="sky-center" role="status" aria-label={statusAriaLabel(state, locale)}>
            <small>{stateKicker(state, locale)}</small>
            {state.kind !== "neutral" ? (
              <>
                <LiveDuration ms={state.elapsedMs} />
                <span>
                  {t(locale, "state.since")} {formatClock(new Date(state.since))}
                </span>
              </>
            ) : null}
            {state.sinceLastFeedMs !== null && state.kind !== "feeding" ? (
              <span>
                {t(locale, "state.lastFeed")} {formatDuration(state.sinceLastFeedMs, locale)}
              </span>
            ) : null}
          </div>
        </section>

        <section className="sky-glass sky-nowcard">
          {hint.kind === "needs-birth-date" ? (
            <button type="button" className="sky-form-link" onClick={onAvatar}>
              {t(locale, "age.setBirthDate")}
            </button>
          ) : hintCopy ? (
            <p className="sky-hint" data-testid="sky-hint">
              {hintCopy}
            </p>
          ) : null}

          <div className="sky-acts">
            <button
              type="button"
              className="sky-btn sky-btn-pri"
              onClick={() => onQuickLog(primary.action)}
            >
              {t(locale, primary.labelKey)}
            </button>
            {(["left", "right"] as const).map((side) => {
              const letter = sideLetter(side, locale);
              const next = nextSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  className="sky-btn"
                  onClick={() => onQuickLog({ type: "start-side", side })}
                >
                  {letter}
                  {next ? (
                    <>
                      {" "}
                      <em>{t(locale, "breast.next")}</em>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="sky-acts sky-acts-3">
            {(["wet", "dirty", "both"] as const).map((condition) => (
              <button
                key={condition}
                type="button"
                className="sky-btn"
                onClick={() => onQuickLog({ type: "diaper", condition })}
              >
                {t(locale, `diaper.${condition}`)}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="sky-form-link"
            data-action="open-form-medicine"
            onClick={() => onOpenLogger({ kind: "medicine", editId: null })}
          >
            {t(locale, "action.fullForm")}
          </button>
        </section>

        <section className="sky-quick">
          <button
            type="button"
            className="sky-q sky-k-sleep"
            data-action="open-form-sleep"
            onClick={() => onOpenLogger({ kind: "sleep", editId: null })}
          >
            <span className="sky-q-orb">
              <ActivityGlyph kind="sleep" size="row" />
            </span>
            <span className="sky-q-label">{t(locale, "sleep.title")}</span>
          </button>
          <button
            type="button"
            className="sky-q sky-k-breast"
            data-action="open-form-breast"
            aria-label={`${t(locale, "breast.title")}, ${t(locale, "action.fullForm")}`}
            onClick={() => onOpenLogger({ kind: "breast", editId: null })}
          >
            <span className="sky-q-orb">
              <ActivityGlyph kind="breast" size="row" />
            </span>
            <span className="sky-q-label">{t(locale, "breast.title")}</span>
          </button>
          <button
            type="button"
            className="sky-q sky-k-diaper"
            data-action="open-form-diaper"
            aria-label={`${t(locale, "diaper.title")}, ${t(locale, "action.fullForm")}`}
            onClick={() => onOpenLogger({ kind: "diaper", editId: null })}
          >
            <span className="sky-q-orb">
              <ActivityGlyph kind="diaper" size="row" />
            </span>
            <span className="sky-q-label">{t(locale, "diaper.title")}</span>
          </button>
          <button
            type="button"
            className="sky-q sky-k-medicine"
            onClick={() => onQuickLog({ type: "medicine" })}
          >
            <span className="sky-q-orb">
              <ActivityGlyph kind="medicine" size="row" />
            </span>
            <span className="sky-q-label">{t(locale, "medicine.title")}</span>
          </button>
          <button
            type="button"
            className="sky-q sky-k-health"
            onClick={() => onOpenLogger({ kind: "health", editId: null })}
          >
            <span className="sky-q-orb">
              <ActivityGlyph kind="health" size="row" />
            </span>
            <span className="sky-q-label">{t(locale, "health.title")}</span>
          </button>
          {store.eventTypes.map((type) => (
            <button
              key={type.id}
              type="button"
              className="sky-q sky-k-custom"
              onClick={() => onOpenLogger({ kind: "custom", typeId: type.id, editId: null })}
            >
              <span className="sky-q-orb">
                <ActivityGlyph kind="custom" icon={type.icon} size="row" />
              </span>
              <span className="sky-q-label">{type.name}</span>
            </button>
          ))}
          <button
            type="button"
            className="sky-q sky-k-custom"
            onClick={() => onOpenLogger({ kind: "new-type" })}
          >
            <span className="sky-q-orb">
              <ActivityGlyph kind="custom" icon="star" size="row" />
            </span>
            <span className="sky-q-label">{t(locale, "eventType.add")}</span>
          </button>
        </section>

        <section className="sky-glass sky-list">
          {recent.map((item) => {
            const at = new Date(today.getTime() + item.minute * 60_000);
            return (
              <button
                key={item.id}
                type="button"
                className={`sky-li sky-k-${item.kind}`}
                onClick={() => onEdit(item.id)}
              >
                <span className="sky-li-ic">{item.glyph}</span>
                <span className="sky-li-grow">
                  {item.title}
                  <small className="sky-tabular">{formatClock(at)}</small>
                </span>
              </button>
            );
          })}
          <button type="button" className="sky-more" onClick={onSeeDay}>
            {t(locale, "day.seeAll")}
          </button>
        </section>
      </div>
    </div>
  );
}
