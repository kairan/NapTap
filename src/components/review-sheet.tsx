"use client";

import { useId, useState } from "react";
import { Check, Ellipsis, Trash2 } from "lucide-react";
import { EventGlyph, toneForEntry } from "@/components/event-glyph";
import { useTracker } from "@/components/tracker";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { agoLabel } from "@/lib/clock";
import { entryConflict, entryTitle, formatAmount } from "@/lib/entries";
import {
  applyTimeOfDay,
  applyTimeOfDayRelative,
  formatClock,
  formatDuration,
  toTimeValue,
} from "@/lib/time";
import type { Entry } from "@/lib/types";

export function ReviewSheet({
  entry,
  now,
  onClose,
  onEdit,
  onRemove,
}: {
  entry: Entry | null;
  now: Date;
  onClose: () => void;
  onEdit: (entry: Entry) => void;
  onRemove: (entry: Entry) => void;
}) {
  return (
    <Drawer
      open={entry !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      swipeDirection="down"
      showSwipeHandle
    >
      <DrawerContent className="rounded-t-[2rem] [--drawer-inset:0.75rem] data-[swipe-direction=down]:rounded-t-[2rem]">
        {entry ? (
          <ReviewBody
            key={entry.id}
            entry={entry}
            now={now}
            onClose={onClose}
            onEdit={onEdit}
            onRemove={onRemove}
          />
        ) : (
          <DrawerHeader>
            <DrawerTitle>Entry</DrawerTitle>
            <DrawerDescription>Review a logged time.</DrawerDescription>
          </DrawerHeader>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function ReviewBody({
  entry,
  now,
  onClose,
  onEdit,
  onRemove,
}: {
  entry: Entry;
  now: Date;
  onClose: () => void;
  onEdit: (entry: Entry) => void;
  onRemove: (entry: Entry) => void;
}) {
  const startId = useId();
  const endId = useId();
  const whenId = useId();
  const { entries, updateEntry } = useTracker();
  const [error, setError] = useState<string | null>(null);
  const meta = reviewMeta(entry, now);

  function save(next: Entry) {
    const conflict = entryConflict(entries, next);
    if (conflict) {
      setError(conflict);
      return;
    }
    setError(null);
    updateEntry(next);
  }

  return (
    <div className="flex flex-col gap-6 px-4 pt-2 pb-8">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="rounded-full"
          aria-label="Remove"
          onClick={() => onRemove(entry)}
        >
          <Trash2 />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="rounded-full"
          aria-label="More details"
          onClick={() => onEdit(entry)}
        >
          <Ellipsis />
        </Button>
      </div>

      <DrawerHeader className="items-center gap-3 p-0">
        <EventGlyph tone={toneForEntry(entry)} size="lg" />
        <DrawerTitle className="text-xl">{entryTitle(entry)}</DrawerTitle>
        <DrawerDescription className="sr-only">Tap a time to change it.</DrawerDescription>
      </DrawerHeader>

      {entry.kind === "solid" ? (
        <FieldGroup className="items-center">
          <TimeField
            id={whenId}
            label="When"
            value={toTimeValue(new Date(entry.at))}
            onChange={(time) => {
              const at = applyTimeOfDay(entry.at, time);
              if (at) save({ ...entry, at });
            }}
          />
        </FieldGroup>
      ) : (
        <FieldGroup className="flex-row items-center justify-center gap-2">
          <TimeField
            id={startId}
            label="Started"
            value={toTimeValue(new Date(entry.startedAt))}
            onChange={(time) => {
              const startedAt = applyTimeOfDayRelative(
                entry.startedAt,
                time,
                entry.endedAt ?? new Date().toISOString(),
                "start",
              );
              if (startedAt) save({ ...entry, startedAt });
            }}
          />
          <span className="font-heading text-4xl font-medium text-muted-foreground">–</span>
          <TimeField
            id={endId}
            label="Ended"
            value={entry.endedAt ? toTimeValue(new Date(entry.endedAt)) : ""}
            onChange={(time) => {
              const endedAt = entry.endedAt
                ? applyTimeOfDayRelative(entry.endedAt, time, entry.startedAt, "end")
                : applyTimeOfDayRelative(
                    new Date().toISOString(),
                    time,
                    entry.startedAt,
                    "end",
                  );
              if (endedAt) save({ ...entry, endedAt });
            }}
          />
        </FieldGroup>
      )}

      <p className="text-center text-sm text-muted-foreground">{meta}</p>
      {error ? <FieldError className="text-center">{error}</FieldError> : null}

      <div className="flex justify-center">
        <Button
          type="button"
          size="icon-lg"
          className="size-14 rounded-full"
          aria-label="Done"
          onClick={onClose}
        >
          <Check />
        </Button>
      </div>
    </div>
  );
}

function TimeField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field className="w-auto gap-0">
      <FieldLabel htmlFor={id} className="sr-only">
        {label}
      </FieldLabel>
      <Input
        id={id}
        type="time"
        value={value}
        className="h-auto w-[8.75rem] border-0 bg-transparent p-0 text-center font-heading text-4xl font-medium tabular-nums shadow-none dark:bg-transparent"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function reviewMeta(entry: Entry, now: Date): string {
  if (entry.kind === "solid") {
    const when = new Date(entry.at);
    const amount = entry.amount === null ? null : formatAmount(entry.amount, entry.unit);
    return [amount, agoLabel(when, now)].filter(Boolean).join(" · ");
  }
  const start = new Date(entry.startedAt);
  if (!entry.endedAt) {
    return `${formatClock(Math.max(0, now.getTime() - start.getTime()))} so far`;
  }
  const end = new Date(entry.endedAt);
  const amount =
    entry.kind === "bottle" && entry.amount !== null
      ? formatAmount(entry.amount, entry.unit)
      : null;
  return [formatDuration(Math.max(0, end.getTime() - start.getTime())), amount, agoLabel(end, now)]
    .filter(Boolean)
    .join(" · ");
}
