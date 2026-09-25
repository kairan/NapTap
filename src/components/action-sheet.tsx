"use client";

import { EventGlyph, type EventTone, iconForTone } from "@/components/event-glyph";
import { useTracker } from "@/components/tracker";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  activeBottle,
  activeBreast,
  activeSleep,
  lastBottleMeta,
  lastBreastSide,
  lastFeedLabel,
  newId,
} from "@/lib/entries";
import { agoLabel, lastWakeAt } from "@/lib/clock";
import type { Entry } from "@/lib/types";

export function ActionSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    now,
    entries,
    startSleep,
    endSleep,
    startBreast,
    endBreast,
    startBottle,
    endBottle,
    addEntry,
  } = useTracker();
  const nowDate = new Date(now);
  const asleep = activeSleep(entries);
  const feeding = activeBreast(entries);
  const bottling = activeBottle(entries);
  const wake = lastWakeAt(entries);
  const lastFeed = lastFeedLabel(entries, nowDate);

  const actions: {
    id: string;
    tone: EventTone;
    label: string;
    detail: string;
    disabled?: boolean;
    onPress: () => void;
  }[] = [
    {
      id: "wake",
      tone: "wake",
      label: "Woke",
      detail: asleep
        ? "End sleep"
        : wake
          ? agoLabel(wake, nowDate)
          : "Already up",
      disabled: !asleep,
      onPress: () => {
        if (asleep) endSleep(asleep.id);
      },
    },
    {
      id: "nap",
      tone: "nap",
      label: asleep?.sleepKind === "nap" ? "End nap" : "Nap",
      detail: asleep?.sleepKind === "nap" ? "Tap to wake" : "Start a nap",
      onPress: () => {
        if (asleep?.sleepKind === "nap") {
          endSleep(asleep.id);
          return;
        }
        if (asleep?.sleepKind === "night") {
          endSleep(asleep.id);
          startSleep("nap", "");
          return;
        }
        startSleep("nap", "");
      },
    },
    {
      id: "bed",
      tone: "bed",
      label: asleep?.sleepKind === "night" ? "End night" : "Bedtime",
      detail: asleep?.sleepKind === "night" ? "Tap to wake" : "Start night sleep",
      onPress: () => {
        if (asleep?.sleepKind === "night") {
          endSleep(asleep.id);
          return;
        }
        if (asleep?.sleepKind === "nap") {
          endSleep(asleep.id);
          startSleep("night", "");
          return;
        }
        startSleep("night", "");
      },
    },
    {
      id: "bottle",
      tone: "bottle",
      label: bottling ? "End bottle" : "Bottle",
      detail: bottling ? "Tap to finish" : lastFeed === "None" ? "Start a bottle" : lastFeed,
      onPress: () => {
        if (bottling) {
          endBottle(bottling.id);
          return;
        }
        const last = lastBottleMeta(entries);
        startBottle(last.feedType, last.unit, "");
      },
    },
    {
      id: "breast",
      tone: "breast",
      label: feeding ? "End breast" : "Breast",
      detail: feeding ? "Tap to finish" : "Start a feed",
      onPress: () => {
        if (feeding) {
          endBreast(feeding.id);
          return;
        }
        startBreast(lastBreastSide(entries), "");
      },
    },
    {
      id: "solid",
      tone: "solid",
      label: "Solids",
      detail: "Log a meal now",
      onPress: () => {
        const entry: Entry = {
          id: newId(),
          kind: "solid",
          feedType: "Solids",
          amount: null,
          unit: "other",
          at: new Date().toISOString(),
          note: "",
        };
        addEntry(entry);
      },
    },
  ];

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      swipeDirection="down"
      showSwipeHandle
    >
      <DrawerContent className="rounded-t-[2rem] [--drawer-inset:0.75rem] data-[swipe-direction=down]:rounded-t-[2rem]">
        <DrawerHeader className="sr-only">
          <DrawerTitle>Log</DrawerTitle>
          <DrawerDescription>Tap to start or finish something.</DrawerDescription>
        </DrawerHeader>
        <div className="grid grid-cols-3 gap-x-2 gap-y-6 px-4 pt-6 pb-8">
          {actions.map((action) => {
            const Icon = iconForTone(action.tone);
            return (
              <Button
                key={action.id}
                type="button"
                variant="ghost"
                className="h-auto flex-col gap-2 px-1 py-2 text-center whitespace-normal"
                disabled={action.disabled}
                onClick={() => {
                  if (action.disabled) return;
                  action.onPress();
                  onClose();
                }}
              >
                <EventGlyph tone={action.tone} icon={Icon} size="lg" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{action.label}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">{action.detail}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
