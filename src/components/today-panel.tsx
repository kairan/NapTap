"use client";

import { useId, useState } from "react";
import { Moon } from "lucide-react";
import { ChoiceGroup } from "@/components/choice-group";
import { useTracker } from "@/components/tracker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  activeBottle,
  activeBreast,
  activeSleep,
  asSide,
  asSleepKind,
  awakeCopy,
  feedCountOnDay,
  lastBottleMeta,
  lastBreastSide,
  lastFeedLabel,
  parseAmount,
  sinceCopy,
  sleepMsOnDay,
} from "@/lib/entries";
import { formatClock, formatDuration, inferSleepKind } from "@/lib/time";
import type { BottleEntry, SleepKind } from "@/lib/types";

export function TodayPanel({
  sleepChoice,
  onSleepChoice,
  draftNote,
  onDraftNote,
  onSolid,
}: {
  sleepChoice: SleepKind | "auto";
  onSleepChoice: (choice: SleepKind | "auto") => void;
  draftNote: string;
  onDraftNote: (note: string) => void;
  onSolid: () => void;
}) {
  const noteId = useId();
  const { now, entries, startSleep, endSleep, startBreast, endBreast, startBottle, endBottle, updateEntry } =
    useTracker();
  const nowDate = new Date(now);
  const asleep = activeSleep(entries);
  const feeding = activeBreast(entries);
  const bottling = activeBottle(entries);
  const kind: SleepKind = asleep
    ? asleep.sleepKind
    : sleepChoice === "auto"
      ? inferSleepKind(nowDate)
      : sleepChoice;
  const sleepToday = sleepMsOnDay(entries, nowDate, nowDate);
  const feedsToday = feedCountOnDay(entries, nowDate, nowDate);
  const elapsed = asleep ? Math.max(0, now - Date.parse(asleep.startedAt)) : 0;
  const feedElapsed = feeding ? Math.max(0, now - Date.parse(feeding.startedAt)) : 0;
  const bottleElapsed = bottling ? Math.max(0, now - Date.parse(bottling.startedAt)) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardDescription>Right now</CardDescription>
          <CardTitle>
            <span className="flex flex-wrap items-center gap-2">
              {asleep ? "Asleep" : "Awake"}
              {asleep ? (
                <Badge variant="secondary">{asleep.sleepKind === "night" ? "Night" : "Nap"}</Badge>
              ) : null}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          {asleep ? (
            <>
              <p className="text-5xl font-medium tracking-tight tabular-nums" aria-hidden="true">
                {formatClock(elapsed)}
              </p>
              <p className="sr-only">Asleep for {formatDuration(elapsed)}</p>
              <p className="text-sm text-muted-foreground">{sinceCopy(asleep.startedAt, nowDate)}</p>
            </>
          ) : (
            <p className="text-lg">{awakeCopy(entries, nowDate)}</p>
          )}
        </CardContent>
        <CardFooterSleep
          kind={kind}
          noteId={noteId}
          note={asleep ? asleep.note : draftNote}
          asleep={Boolean(asleep)}
          onKind={(next) => {
            if (asleep) updateEntry({ ...asleep, sleepKind: next });
            else onSleepChoice(next);
          }}
          onNote={(next) => {
            if (asleep) updateEntry({ ...asleep, note: next });
            else onDraftNote(next);
          }}
          onPress={() => {
            if (asleep) {
              endSleep(asleep.id);
              return;
            }
            startSleep(kind, draftNote);
            onDraftNote("");
            onSleepChoice("auto");
          }}
        />
      </Card>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Last feed" value={lastFeedLabel(entries, nowDate)} />
        <Stat label="Sleep today" value={sleepToday <= 0 ? "0m" : formatDuration(sleepToday)} />
        <Stat label="Feeds today" value={String(feedsToday)} />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Log a feed</h2>
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            size="xl"
            variant={feeding ? "default" : "secondary"}
            className="h-auto min-h-14 whitespace-normal px-2"
            onClick={() => {
              if (feeding) {
                endBreast(feeding.id);
                return;
              }
              startBreast(lastBreastSide(entries), "");
            }}
          >
            {feeding ? `End ${formatClock(feedElapsed)}` : "Breast"}
          </Button>
          <Button
            type="button"
            size="xl"
            variant={bottling ? "default" : "secondary"}
            className="h-auto min-h-14 whitespace-normal px-2"
            onClick={() => {
              if (bottling) {
                endBottle(bottling.id);
                return;
              }
              const last = lastBottleMeta(entries);
              startBottle(last.feedType, last.unit, "");
            }}
          >
            {bottling ? `End ${formatClock(bottleElapsed)}` : "Bottle"}
          </Button>
          <Button
            type="button"
            size="xl"
            variant="secondary"
            className="h-auto min-h-14 whitespace-normal px-2"
            onClick={onSolid}
          >
            Solids
          </Button>
        </div>
        {feeding ? (
          <ChoiceGroup
            label="Side"
            value={feeding.side}
            options={[
              { value: "left", label: "Left" },
              { value: "right", label: "Right" },
              { value: "both", label: "Both" },
            ]}
            onChange={(value) => updateEntry({ ...feeding, side: asSide(value) })}
          />
        ) : null}
        {bottling ? <BottleAmountFields key={bottling.id} entry={bottling} /> : null}
      </div>

      {entries.length === 0 ? (
        <Empty className="border lg:hidden">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Moon />
            </EmptyMedia>
            <EmptyTitle>Nothing logged yet</EmptyTitle>
            <EmptyDescription>
              Start a sleep or save a feed when it happens. It stays on this phone.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
    </div>
  );
}

function CardFooterSleep({
  kind,
  noteId,
  note,
  asleep,
  onKind,
  onNote,
  onPress,
}: {
  kind: SleepKind;
  noteId: string;
  note: string;
  asleep: boolean;
  onKind: (kind: SleepKind) => void;
  onNote: (note: string) => void;
  onPress: () => void;
}) {
  return (
    <CardFooter className="flex-col items-stretch gap-4">
      <ChoiceGroup
        label="Nap or night"
        value={kind}
        options={[
          { value: "nap", label: "Nap" },
          { value: "night", label: "Night" },
        ]}
        onChange={(value) => onKind(asSleepKind(value))}
      />
      <Field>
        <FieldLabel htmlFor={noteId}>Note</FieldLabel>
        <Textarea
          id={noteId}
          value={note}
          maxLength={500}
          placeholder="White noise on, a little restless"
          onChange={(event) => onNote(event.target.value)}
        />
        <FieldDescription>
          {asleep
            ? "Optional. It’s saved with this sleep."
            : "Optional. Guessed nap or night from the clock — change it if that’s wrong."}
        </FieldDescription>
      </Field>
      <Button type="button" size="hero" className="w-full" onClick={onPress}>
        <Moon data-icon="inline-start" />
        {asleep ? "End sleep" : "Start sleep"}
      </Button>
    </CardFooter>
  );
}

function BottleAmountFields({ entry }: { entry: BottleEntry }) {
  const amountId = useId();
  const { updateEntry } = useTracker();
  const [amount, setAmount] = useState(entry.amount === null ? "" : String(entry.amount));
  const unitLabel = entry.unit === "oz" ? "oz" : entry.unit === "ml" ? "ml" : "";

  function onAmount(value: string) {
    setAmount(value);
    if (!value.trim()) {
      updateEntry({ ...entry, amount: null });
      return;
    }
    const parsed = parseAmount(value);
    if (parsed === null) return;
    updateEntry({ ...entry, amount: parsed });
  }

  return (
    <Field>
      <FieldLabel htmlFor={amountId}>{unitLabel ? `Amount (${unitLabel})` : "Amount"}</FieldLabel>
      <Input
        id={amountId}
        inputMode="decimal"
        autoComplete="off"
        placeholder={entry.unit === "oz" ? "4" : "120"}
        value={amount}
        className="h-11"
        onChange={(event) => onAmount(event.target.value)}
      />
      <FieldDescription>Optional. Add it now or later in the log.</FieldDescription>
    </Field>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="tabular-nums">{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}
