"use client";

import { EventGlyph } from "@/components/event-glyph";
import { useTracker } from "@/components/tracker";
import { feedCountOnDay, lastFeedLabel, sleepMsOnDay } from "@/lib/entries";
import { endedNapsOnDay, lastWakeAt } from "@/lib/clock";
import { displayName, formatDuration } from "@/lib/time";

export function StatsScreen() {
  const { now, baby, entries } = useTracker();
  const nowDate = new Date(now);
  const sleepToday = sleepMsOnDay(entries, nowDate, nowDate);
  const feedsToday = feedCountOnDay(entries, nowDate, nowDate);
  const naps = endedNapsOnDay(entries, nowDate);
  const wake = lastWakeAt(entries);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-8 px-6 pt-8">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Today
        </p>
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          {displayName(baby.name)}
        </h1>
      </header>

      <div className="grid grid-cols-2 gap-4">
        <Stat
          tone="nap"
          label="Sleep"
          value={sleepToday <= 0 ? "0m" : formatDuration(sleepToday)}
        />
        <Stat tone="bottle" label="Feeds" value={String(feedsToday)} />
        <Stat tone="nap" label="Naps" value={String(naps)} />
        <Stat
          tone="wake"
          label="Since last feed"
          value={lastFeedLabel(entries, nowDate)}
        />
      </div>

      <p className="text-sm text-muted-foreground">
        {wake
          ? `Last woke at ${wake.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`
          : "The clock fills in as you tap +."}
      </p>
    </div>
  );
}

function Stat({
  tone,
  label,
  value,
}: {
  tone: "wake" | "nap" | "bottle";
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-card/70 px-4 py-5 ring-1 ring-foreground/6">
      <EventGlyph tone={tone} size="sm" />
      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-heading text-2xl font-medium tracking-tight tabular-nums">{value}</p>
      </div>
    </div>
  );
}
