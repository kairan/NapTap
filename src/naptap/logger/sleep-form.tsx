"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { removeEntryQuestion } from "@/naptap/domain/event-title.ts";
import { t } from "@/naptap/i18n.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import { openSleep, resumeSleep, sleepKindOf, stopSleep } from "@/naptap/domain/log/sleep.ts";
import { saveTimed } from "@/naptap/domain/log/timed.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import type { Locale, SleepEntry, SleepKind } from "@/naptap/domain/types.ts";
import { ResumeButton, StopButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { SleepKindRow } from "./sleep-kind-row.tsx";
import { SleepOverlapNote } from "./sleep-overlap-note.tsx";
import { Card, DurationRow, NoteRow, StampRow } from "./rows.tsx";
import { durationLabel, runningSubtitle } from "./timer-labels.ts";
import { elapsedMs, intervalProblem } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useInterval } from "./use-interval.ts";

/** The edit page of a sleep. Starting one is new-sleep-form.tsx. */
export function SleepForm({
  entry,
  locale,
  now,
  onClose,
}: {
  entry: SleepEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store, readNow } = useLog();
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  const [pauseEdit, setPauseEdit] = useState<number | null>(null);
  // Null until the parent taps a chip: the kind stays as stored, or follows the start hour.
  const [chosenKind, setChosenKind] = useState<SleepKind | null>(null);
  const shownKind = chosenKind ?? sleepKindOf({ ...entry, startedAt: form.startedAt });
  const problem = useFormProblem();
  // Parar and Retomar take turns in one place.
  const allowTap = useFlipTap();
  const storedPauseMs = entry.pausedMs ?? 0;
  // The pause is part of the sleep, so it can be no longer than the sleep so far.
  const spanMs = elapsedMs(entry, form.startedAt, form.endedAt, now);
  const pauseMs = Math.min(pauseEdit ?? storedPauseMs, spanMs);

  const timesProblem = intervalProblem(entry, form.startedAt, form.endedAt, now);
  const overlapSpan = timesProblem
    ? null
    : { startedAt: form.startedAt, endedAt: running ? null : (form.endedAt ?? entry.endedAt) };

  function save(): boolean {
    const refused = intervalProblem(entry, form.startedAt, form.endedAt, readNow());
    if (refused) return problem.refuse(t(locale, refused));
    const saved = commit((state, at) =>
      saveTimed(
        state,
        entry.id,
        {
          note: form.note,
          startedAt: form.startedAt,
          endedAt: form.endedAt,
          pauseMs,
          ...(chosenKind ? { sleepKind: chosenKind } : {}),
        },
        at,
      ),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone="naptap-kind-sleep"
      glyph={<ActivityGlyph kind="sleep" size="row" />}
      title={t(locale, "orb.sleep")}
      subtitle={runningSubtitle(locale, entry.endedAt, now)}
      hero={durationLabel(Math.max(0, spanMs - pauseMs), running, locale)}
      running={running}
      dirty={form.dirty || pauseMs !== storedPauseMs || (chosenKind !== null && chosenKind !== sleepKindOf(entry))}
      problem={problem.text}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        running ? (
          <StopButton
            label={t(locale, "timer.stop")}
            onClick={() => allowTap("timer", "stop") && commit((state, at) => stopSleep(state, entry.id, at))}
          />
        ) : openSleep(store) ? null : (
          <ResumeButton
            label={t(locale, "timer.resume")}
            onClick={() => allowTap("timer", "resume") && commit((state, at) => resumeSleep(state, entry.id, at))}
          />
        )
      }
    >
      <Card>
        <SleepKindRow
          value={shownKind}
          locale={locale}
          onChange={(value) => problem.edit(setChosenKind, value)}
        />
        <StampRow
          id="sleep-start"
          label={t(locale, "card.started")}
          value={form.startedAtLocal}
          locale={locale}
          onChange={(value) => problem.edit(form.setStartedAtLocal, value)}
        />
        {running ? null : (
          <StampRow
            id="sleep-end"
            label={t(locale, "card.ended")}
            value={form.endedAtLocal}
            locale={locale}
            onChange={(value) => problem.edit(form.setEndedAtLocal, value)}
          />
        )}
        <DurationRow
          id="sleep-pause"
          label={t(locale, "card.pause")}
          valueMs={pauseMs}
          maxMs={spanMs}
          locale={locale}
          onChange={(value) => problem.edit(setPauseEdit, value)}
        />
        <NoteRow locale={locale} value={form.note} onChange={(value) => problem.edit(form.setNote, value)} />
      </Card>
      <SleepOverlapNote locale={locale} selfId={entry.id} span={overlapSpan} now={now} />
    </EditFrame>
  );
}
