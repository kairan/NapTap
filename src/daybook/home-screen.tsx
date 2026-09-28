"use client";

import {
  Bell,
  Check,
  ChevronDown,
  Clock,
  Download,
  MessageCircle,
  Moon,
  Search,
  Sun,
  User,
} from "lucide-react";
import { useState } from "react";
import { dayKey, startOfDay } from "../lib/time.ts";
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
  daySummary,
  homeRows,
  predictionCopy,
  timelineDays,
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
  const locale = store.locale;
  const nowDate = new Date(now);
  const { baby, entries } = store;
  const trimmedName = baby.name.trim();
  const initial = babyInitial(baby.name);
  const age = ageLine(baby, nowDate, locale);
  const emptyAge = age === t(locale, "age.setBirthDate");
  const prediction = predictionCopy(locale);
  const summary = daySummary(entries, nowDate, locale);
  const rows = homeRows(entries, nowDate, locale);
  const todayKey = dayKey(nowDate);
  const todayStrip = timelineDays(entries, nowDate, "all", null, locale).find(
    (day) => day.key === todayKey,
  );
  const nowMinute =
    (nowDate.getTime() - startOfDay(nowDate).getTime()) / 60_000;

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

        <p className="text-sm text-muted-foreground">{dateLine(nowDate, locale)}</p>

        {todayStrip ? (
          <DayStrip day={todayStrip} showNow nowMinute={nowMinute} />
        ) : null}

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
                {row.open ? (
                  <button
                    type="button"
                    data-action="edit-entry"
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    onClick={() => onEdit(row.id)}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    {body}
                  </div>
                )}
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
