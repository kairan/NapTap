"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import { removeEntryQuestion } from "@/naptap/domain/event-title.ts";
import { t } from "@/naptap/i18n.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import { openSleep, resumeSleep, saveSleep, sleepKindFromStart, sleepKindOf, stopSleep } from "@/naptap/domain/log/sleep.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import type { Locale, SleepEntry, SleepKind } from "@/naptap/domain/types.ts";
import { DockNote, ResumeButton, StopButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { SleepKindRow } from "./sleep-kind-row.tsx";
import { SleepOverlapNote } from "./sleep-overlap-note.tsx";
import { Card, DurationRow, NoteRow, StampRow } from "./rows.tsx";
import { durationLabel, runningSubtitle } from "./timer-labels.ts";
import { elapsedMs, intervalProblem } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useInterval } from "./use-interval.ts";
import { parseNote } from "./typed-text.ts";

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
  const { commit, store } = useLog();
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  const otherRunning = !running && openSleep(store) !== null;
  const [pauseEdit, setPauseEdit] = useState<number | null>(null);
  // Null until the parent taps a chip. The chips press only what is stored or tapped; the title's
  // glyph and tag read the sleep as every screen does, the pick or the start hour.
  const [chosenKind, setChosenKind] = useState<SleepKind | null>(null);
  const storedKind = entry.sleepKind ?? null;
  const shownKind = chosenKind ?? sleepKindOf({ ...entry, startedAt: form.startedAt });
  const problem = useFormProblem();
  // Parar and Retomar take turns in one place.
  const allowTap = useFlipTap();
  const storedPauseMs = entry.pausedMs ?? 0;
  const spanMs = elapsedMs(entry, form.startedAt, form.endedAt, now);
  // As typed, even when longer than the sleep: Guardar refuses it, and says so under the row.
  const pauseMs = pauseEdit ?? storedPauseMs;
  const pauseRefused = problem.refused === "form.pauseTooLong";

  const timesProblem = intervalProblem(entry, form.startedAt, form.endedAt, now);
  const overlapSpan = timesProblem
    ? null
    : { startedAt: form.startedAt, endedAt: running ? null : (form.endedAt ?? entry.endedAt) };

  function save(): boolean {
    // The log refuses times it cannot hold with the rule the row above uses, and says why.
    const saved = commit((state, at) =>
      saveSleep(
        state,
        entry.id,
        {
          note: parseNote(form.note),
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
      tone={`naptap-kind-sleep is-${shownKind}`}
      glyph={<ActivityGlyph kind="sleep" sleep={{ kind: shownKind, running }} size="row" />}
      title={t(locale, "orb.sleep")}
      titleTag={<SleepTag look={{ kind: shownKind, running }} locale={locale} />}
      subtitle={runningSubtitle(locale, entry.endedAt, now)}
      hero={durationLabel(Math.max(0, spanMs - pauseMs), running, locale)}
      running={running}
      dirty={form.dirty || pauseMs !== storedPauseMs || (chosenKind !== null && chosenKind !== storedKind)}
      problem={pauseRefused ? null : problem.text}
      locale={locale}
      save={save}
      quietSave={running}
      remove={() => commit((state) => deleteEntry(state, entry.id)).ok}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        running ? (
          <StopButton
            label={t(locale, "timer.stop")}
            onClick={() => allowTap("timer", "stop") && commit((state, at) => stopSleep(state, entry.id, at))}
          />
        ) : (
          <>
            {/* One sleep runs at a time: with another running, Retomar waits and says why. */}
            {otherRunning ? <DockNote text={t(locale, "form.sleepRunningElsewhere")} /> : null}
            <ResumeButton
              label={t(locale, "timer.resume")}
              disabled={otherRunning}
              onClick={() => allowTap("timer", "resume") && commit((state, at) => resumeSleep(state, entry.id, at))}
            />
          </>
        )
      }
    >
      <Card>
        <SleepKindRow
          value={chosenKind ?? storedKind}
          byStart={sleepKindFromStart(form.startedAt)}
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
          locale={locale}
          onChange={(value) => problem.edit(setPauseEdit, value)}
        />
        {pauseRefused ? (
          <p role="alert" className="naptap-edit-problem">
            {problem.text}
          </p>
        ) : null}
        <NoteRow locale={locale} value={form.note} onChange={(value) => problem.edit(form.setNote, value)} />
      </Card>
      <SleepOverlapNote locale={locale} selfId={entry.id} span={overlapSpan} now={now} />
    </EditFrame>
  );
}
