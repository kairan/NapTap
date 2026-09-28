"use client";

import {
  Bell,
  Download,
  MessageCircle,
  Search,
  Sun,
  User,
} from "lucide-react";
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
  homeRows,
  predictionCopy,
  todayCounts,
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
  onPauseBreast,
  onResumeBreast,
  onAvatar,
  onEditBirth,
}: {
  onOpen: (kind: ActivityKind) => void;
  onPauseBreast: () => void;
  onResumeBreast: (side: "left" | "right") => void;
  onAvatar: () => void;
  onEditBirth: () => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const { baby, entries } = store;
  const trimmedName = baby.name.trim();
  const initial = babyInitial(baby.name);
  const age = ageLine(baby, nowDate, locale);
  const emptyAge = age === t(locale, "age.setBirthDate");
  const prediction = predictionCopy(locale);
  const counts = todayCounts(entries, nowDate);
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

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex justify-between gap-2">
          {CIRCLE_KINDS.map((kind) => {
            const label = circleLabel(entries, kind, nowDate, locale);
            return (
              <button
                key={kind}
                type="button"
                className="flex flex-col items-center gap-1"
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
          <p className="text-sm text-muted-foreground">{age}</p>
        )}

        {counts.length > 0 ? (
          <div className="flex flex-wrap gap-3">
            {counts.map(({ kind, count }) => (
              <div key={kind} className="flex items-center gap-1.5 text-sm">
                <ActivityGlyph kind={kind} size="row" />
                <span>{count}</span>
              </div>
            ))}
          </div>
        ) : null}

        <ul className="flex flex-col gap-2">
          {rows.map((row) => {
            const breastEntry =
              row.kind === "breast" && row.open
                ? (entries.find(
                    (entry) => entry.id === row.id && entry.kind === "breast",
                  ) as BreastEntry | undefined)
                : undefined;
            const runningSide = breastEntry ? activeSide(breastEntry) : null;

            return (
              <li
                key={row.id}
                className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
              >
                <ActivityGlyph kind={row.kind} size="row" />
                <div className="min-w-0 flex-1">
                  {row.nameLabel ? (
                    <p className="truncate text-sm font-medium">{row.nameLabel}</p>
                  ) : null}
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    {row.sun ? (
                      <Sun className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                    ) : null}
                    <span>{row.timeLabel}</span>
                    {row.valueLabel ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{row.valueLabel}</span>
                      </>
                    ) : null}
                  </div>
                </div>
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
