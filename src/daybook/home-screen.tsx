"use client";

import {
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MessageCircle,
  Moon,
  Search,
  Sun,
  User,
} from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { startOfDay } from "../lib/time.ts";
import { babyInitial } from "./baby-initial.ts";
import { ActivityGlyph } from "./activity-glyph";
import { DayStrip } from "./day-strip";
import { t } from "./i18n.ts";
import { activeSide } from "./log.ts";
import type { ActivityKind, BreastEntry } from "./types.ts";
import {
  ageLine,
  circleLabel,
  dateLine,
  dayBounds,
  daySummary,
  homeRows,
  parseDayKey,
  predictionCopy,
  shiftDay,
  stripDay,
} from "./view.ts";
import { useDaybook } from "./store.tsx";

const CIRCLE_KINDS: ActivityKind[] = [
  "sleep",
  "breast",
  "medicine",
  "diaper",
  "health",
];

export function HomeScreen({
  onOpen,
  onEdit,
  onPauseBreast,
  onResumeBreast,
  onAvatar,
  onEditBirth,
}: {
  onOpen: (kind: ActivityKind) => void;
  onEdit: (id: string) => void;
  onPauseBreast: () => void;
  onResumeBreast: (side: "left" | "right") => void;
  onAvatar: () => void;
  onEditBirth: () => void;
}) {
  const { store, now } = useDaybook();
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const locale = store.locale;
  const nowDate = new Date(now);
  const { baby, entries } = store;
  const bounds = dayBounds(entries, nowDate);
  const activeKey = focusKey ?? bounds.last;
  const focusDate = parseDayKey(activeKey);
  const isToday = activeKey === bounds.last;
  const trimmedName = baby.name.trim();
  const initial = babyInitial(baby.name);
  const age = ageLine(baby, focusDate, locale);
  const emptyAge = age === t(locale, "age.setBirthDate");
  const prediction = predictionCopy(locale);
  const summary = daySummary(entries, focusDate, nowDate, locale);
  const rows = homeRows(entries, focusDate, nowDate, locale);
  const strip = stripDay(entries, focusDate, nowDate, locale);
  const nowMinute =
    (nowDate.getTime() - startOfDay(nowDate).getTime()) / 60_000;

  function goPrev() {
    if (activeKey <= bounds.first) return;
    setFocusKey(shiftDay(activeKey, -1));
  }

  function goNext() {
    if (isToday) return;
    setFocusKey(shiftDay(activeKey, 1));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    pointerRef.current = { x: event.clientX, y: event.clientY };
    const target = event.currentTarget;
    if (typeof target.setPointerCapture === "function") {
      target.setPointerCapture(event.pointerId);
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = pointerRef.current;
    pointerRef.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) goPrev();
      else goNext();
    }
  }

  function handlePointerCancel() {
    pointerRef.current = null;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goNext();
    }
  }

  return (
    <div className="daybook flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-3 bg-[oklch(0.62_0.14_145)] px-4 py-3 text-white">
        <button
          type="button"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm font-medium"
          data-action="edit-baby"
          onClick={onAvatar}
        >
          {initial ?? <User className="size-4" aria-hidden="true" />}
        </button>
        <p className="min-w-0 flex-1 truncate font-medium">
          {trimmedName || "\u00a0"}
        </p>
        <button type="button" className="p-1" aria-label="Search" data-inert="true">
          <Search className="size-5" aria-hidden="true" />
        </button>
        <button type="button" className="p-1" aria-label="Notifications" data-inert="true">
          <Bell className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4">
        <div className="flex justify-between gap-2">
          {CIRCLE_KINDS.map((kind) => {
            const label = circleLabel(entries, kind, nowDate, locale);
            return (
              <button
                key={kind}
                type="button"
                className="flex flex-col items-center gap-1 transition-transform duration-150 active:scale-95"
                onClick={() => onOpen(kind)}
              >
                <ActivityGlyph kind={kind} size="circle" />
                {label ? (
                  <span className="max-w-[4.5rem] truncate text-center text-[10px] text-muted-foreground">
                    {label}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            data-action="prev-day"
            aria-label={t(locale, "day.previous")}
            disabled={activeKey <= bounds.first}
            className="p-1 text-muted-foreground transition-transform duration-150 active:scale-95 disabled:opacity-40"
            onClick={goPrev}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-action="today"
            aria-label={t(locale, "day.goToday")}
            className="min-w-0 flex-1 truncate text-left text-sm text-muted-foreground"
            onClick={() => setFocusKey(null)}
          >
            {dateLine(focusDate, nowDate, locale)}
          </button>
          <button
            type="button"
            data-action="next-day"
            aria-label={t(locale, "day.next")}
            disabled={isToday}
            className="p-1 text-muted-foreground transition-transform duration-150 active:scale-95 disabled:opacity-40"
            onClick={goNext}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div
          key={activeKey}
          className="daybook-fade-in touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          role="group"
          tabIndex={0}
          aria-label={t(locale, "day.strip")}
          data-day-nav="true"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onKeyDown={handleKeyDown}
        >
          <DayStrip
            day={strip}
            showNow={isToday}
            nowMinute={isToday ? nowMinute : undefined}
          />
        </div>

        <section className="rounded-xl border bg-card p-4">
          <h2 className="font-medium">{prediction.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{prediction.body}</p>
        </section>

        {emptyAge ? (
          <button
            type="button"
            className="text-left text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={onEditBirth}
          >
            {age}
          </button>
        ) : (
          <section className="rounded-xl border bg-card">
            <button
              type="button"
              data-action="toggle-summary"
              aria-expanded={summaryOpen}
              className="flex w-full items-center justify-between px-3 py-3 text-left text-sm text-muted-foreground"
              onClick={() => setSummaryOpen((open) => !open)}
            >
              <span>{age}</span>
              <ChevronDown
                className={`size-4 transition-transform duration-300 ${
                  summaryOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            <div
              className="daybook-summary"
              style={{ gridTemplateRows: summaryOpen ? "1fr" : "0fr" }}
            >
              <ul
                data-summary={summaryOpen ? "open" : undefined}
                inert={summaryOpen ? undefined : true}
                className="flex min-h-0 flex-col overflow-hidden"
              >
                {summary.map((line) => (
                  <li key={line.kind} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <ActivityGlyph kind={line.kind} size="row" />
                    <span className="tabular-nums">{line.count}</span>
                    {line.totalLabel ? <span>{line.totalLabel}</span> : null}
                    {line.detailLabel ? (
                      <span className="min-w-0 truncate text-muted-foreground">
                        {line.detailLabel}
                      </span>
                    ) : null}
                    <Check className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <ul className="flex flex-col gap-2">
          {rows.map((row, index) => {
            const breastEntry =
              row.kind === "breast" && row.open
                ? (entries.find(
                    (entry) => entry.id === row.id && entry.kind === "breast",
                  ) as BreastEntry | undefined)
                : undefined;
            const runningSide = breastEntry ? activeSide(breastEntry) : null;

            const body = (
              <>
                <ActivityGlyph kind={row.kind} size="row" />
                <div className="min-w-0 flex-1">
                  {row.nameLabel ? (
                    <p className="truncate text-sm font-medium">{row.nameLabel}</p>
                  ) : null}
                  <div className="flex items-center gap-1.5 text-sm">
                    <span>{row.timeLabel}</span>
                    {row.sun ? (
                      <Sun className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                    ) : null}
                    {row.night ? (
                      <Moon className="size-3.5 shrink-0 text-sky-300" aria-hidden="true" />
                    ) : null}
                  </div>
                  {row.valueLabel ? (
                    <div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                      {row.kind === "sleep" || row.kind === "breast" ? (
                        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                      ) : null}
                      <span>{row.valueLabel}</span>
                    </div>
                  ) : null}
                </div>
              </>
            );

            return (
              <li
                key={row.id}
                className="daybook-rise flex items-center gap-3 rounded-lg border bg-card px-3 py-2 transition-[transform,background-color] duration-200 hover:bg-white/5 active:scale-[0.99]"
                style={{ animationDelay: `${Math.min(index, 10) * 28}ms` }}
              >
                <button
                  type="button"
                  data-action="edit-entry"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => onEdit(row.id)}
                >
                  {body}
                </button>
                {breastEntry ? (
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className="rounded-md border px-2 py-1 text-xs"
                      onClick={() =>
                        runningSide === "left"
                          ? onPauseBreast()
                          : onResumeBreast("left")
                      }
                    >
                      {runningSide === "left"
                        ? t(locale, "timer.stop")
                        : t(locale, "timer.resume")}
                    </button>
                    <button
                      type="button"
                      className="rounded-md border px-2 py-1 text-xs"
                      onClick={() =>
                        runningSide === "right"
                          ? onPauseBreast()
                          : onResumeBreast("right")
                      }
                    >
                      {runningSide === "right"
                        ? t(locale, "timer.stop")
                        : t(locale, "timer.resume")}
                    </button>
                  </div>
                ) : null}
                <button type="button" className="p-1 text-muted-foreground" data-inert="true">
                  <MessageCircle className="size-4" aria-hidden="true" />
                </button>
                <button type="button" className="p-1 text-muted-foreground" data-inert="true">
                  <Download className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
