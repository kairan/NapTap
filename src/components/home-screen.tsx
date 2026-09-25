"use client";

import { Baby } from "lucide-react";
import { DayClock } from "@/components/day-clock";
import { EventGlyph, type EventTone, iconForTone } from "@/components/event-glyph";
import { useTracker } from "@/components/tracker";
import { Button } from "@/components/ui/button";
import { centerStatus, clockMarkers, sleepArcsOnDay } from "@/lib/clock";
import {
  activeBottle,
  activeBreast,
  activeSleep,
  asSide,
  lastBottleMeta,
  lastBreastSide,
} from "@/lib/entries";
import { displayName, formatAge } from "@/lib/time";

export function HomeScreen({
  onOpenBaby,
  onSelectEntry,
}: {
  onOpenBaby: () => void;
  onSelectEntry: (entryId: string) => void;
}) {
  const {
    now,
    baby,
    entries,
    startSleep,
    endSleep,
    startBreast,
    endBreast,
    startBottle,
    endBottle,
    updateEntry,
  } = useTracker();
  const nowDate = new Date(now);
  const asleep = activeSleep(entries);
  const feeding = activeBreast(entries);
  const bottling = activeBottle(entries);
  const status = centerStatus(entries, nowDate, baby.birthDate);
  const arcs = sleepArcsOnDay(entries, nowDate, nowDate);
  const markers = clockMarkers(entries, nowDate, nowDate, baby.birthDate);
  const age = baby.birthDate ? formatAge(baby.birthDate, nowDate) : null;
  const lastBottle = lastBottleMeta(entries);
  const liveTone: EventTone = asleep
    ? asleep.sleepKind === "night"
      ? "bed"
      : "nap"
    : feeding
      ? "breast"
      : bottling
        ? "bottle"
        : "nap";

  const shortcuts: {
    id: string;
    tone: EventTone;
    label: string;
    onPress: () => void;
  }[] = [
    {
      id: "sleep",
      tone: asleep ? (asleep.sleepKind === "night" ? "bed" : "nap") : "nap",
      label: asleep
        ? asleep.sleepKind === "night"
          ? "End night"
          : "End nap"
        : "Nap",
      onPress: () => {
        if (asleep) {
          endSleep(asleep.id);
          return;
        }
        startSleep("nap", "");
      },
    },
    {
      id: "breast",
      tone: "breast",
      label: feeding ? "End breast" : "Breast",
      onPress: () => {
        if (feeding) {
          endBreast(feeding.id);
          return;
        }
        startBreast(lastBreastSide(entries), "");
      },
    },
    {
      id: "bottle",
      tone: "bottle",
      label: bottling ? "End bottle" : "Bottle",
      onPress: () => {
        if (bottling) {
          endBottle(bottling.id);
          return;
        }
        startBottle(lastBottle.feedType, lastBottle.unit, "");
      },
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between px-5 pt-4">
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="rounded-full"
          aria-label="Baby settings"
          onClick={onOpenBaby}
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-sm font-medium">
            {baby.name.trim() ? initials(displayName(baby.name)) : <Baby className="size-4" />}
          </span>
        </Button>
        <p className="text-sm text-muted-foreground">{age}</p>
        <span className="size-9" aria-hidden="true" />
      </header>

      <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
        <div className="@container flex min-h-0 flex-1 items-center justify-center">
          <DayClock
            arcs={arcs}
            markers={markers}
            eyebrow={status.eyebrow}
            title={status.title}
            subtitle={status.subtitle}
            live={Boolean(asleep || feeding || bottling)}
            liveTone={liveTone}
            onSelect={onSelectEntry}
          />
        </div>

        {feeding ? (
          <div className="flex gap-2">
            {(["left", "right", "both"] as const).map((side) => (
              <Button
                key={side}
                type="button"
                size="sm"
                variant={feeding.side === side ? "default" : "secondary"}
                className="rounded-full"
                onClick={() => updateEntry({ ...feeding, side: asSide(side) })}
              >
                {side === "both" ? "Both" : side === "left" ? "Left" : "Right"}
              </Button>
            ))}
          </div>
        ) : null}

        {bottling ? (
          <div className="flex gap-2">
            {(lastBottle.unit === "oz" ? ["2", "3", "4", "5"] : ["60", "90", "120", "150"]).map(
              (value) => {
                const amount = Number(value);
                return (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={bottling.amount === amount ? "default" : "secondary"}
                    className="rounded-full"
                    onClick={() => updateEntry({ ...bottling, amount })}
                  >
                    {value}
                    {lastBottle.unit === "other" ? "" : lastBottle.unit}
                  </Button>
                );
              },
            )}
          </div>
        ) : null}

        <div className="flex shrink-0 items-start justify-center gap-8 pt-2">
          {shortcuts.map((item) => {
            const Icon = iconForTone(item.tone);
            return (
              <Button
                key={item.id}
                type="button"
                variant={
                  (item.id === "sleep" && asleep) ||
                  (item.id === "breast" && feeding) ||
                  (item.id === "bottle" && bottling)
                    ? "secondary"
                    : "ghost"
                }
                className="h-auto flex-col gap-2 px-2"
                onClick={item.onPress}
              >
                <EventGlyph tone={item.tone} icon={Icon} />
                <span className="text-[11px] font-normal text-muted-foreground">{item.label}</span>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]!.slice(0, 1)}${parts[1]!.slice(0, 1)}`.toUpperCase();
}
