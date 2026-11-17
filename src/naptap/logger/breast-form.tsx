"use client";

import { useState } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { removeEntryQuestion } from "@/naptap/domain/event-title.ts";
import { t } from "@/naptap/i18n.ts";
import { continueSide, openBreast, rewriteBreast, saveFeed, stopBreast } from "@/naptap/domain/log/breast.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import { formatAgo, toDatetimeLocal } from "@/naptap/domain/time.ts";
import type { BreastEntry, Locale, Side } from "@/naptap/domain/types.ts";
import { DockNote, StopButton } from "./buttons.tsx";
import { breastEditView, planBreastEditSave } from "./breast-times.ts";
import { EditFrame } from "./edit-frame.tsx";
import { Card, DurationRow, NoteRow, Row, StampRow } from "./rows.tsx";
import { durationLabel, sideDurationLabel, sideLabel } from "./timer-labels.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { parseNote } from "./typed-text.ts";

const BREAST_SIDES: readonly Side[] = ["left", "right"];

/** The edit page of a feed. Starting one is new-breast-form.tsx. */
export function BreastForm({
  entry,
  locale,
  now,
  onClose,
}: {
  entry: BreastEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store, readNow } = useLog();
  const [note, setNote] = useState(entry.note);
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    toDatetimeLocal(new Date(entry.startedAt)),
  );
  const [pauseEdit, setPauseEdit] = useState<number | null>(null);
  const [leftEdit, setLeftEdit] = useState<number | null>(null);
  const [rightEdit, setRightEdit] = useState<number | null>(null);
  // The end as typed, held as the pause that fills the gap. The start and the sides keep that
  // pause so the end follows; editing the pause itself replaces it.
  const [endEditLocal, setEndEditLocal] = useState<string | null>(null);
  const problem = useFormProblem();
  // A typed pause that would end the feed after now is said under the Pausa row. Any other way to
  // that refusal (a start or a side) is said in the dock, since another row has to change.
  const pauseRefused = problem.refused === "form.breastEndFuture" && pauseEdit !== null;
  const allowTap = useFlipTap();
  const view = breastEditView(
    entry,
    { startedAtLocal, leftEdit, rightEdit, pauseEdit, endEditLocal },
    now,
  );
  const { side, running, finished, totals, leftMs, rightMs, pauseMs } = view;
  const otherOpen = entry.endedAt !== null && openBreast(store) !== null;
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.started")}: ${formatAgo(now - Date.parse(entry.startedAt), locale)}`;

  // The start and the sides keep the pause a typed end just set, then the end follows them.
  // A negative pause was refused, so it is not kept. Editing the pause replaces the end.
  function editTime<T>(set: (value: T) => void, value: T) {
    if (view.typedPauseMs !== null && view.typedPauseMs >= 0) setPauseEdit(view.typedPauseMs);
    setEndEditLocal(null);
    problem.edit(set, value);
  }

  function editPause(value: number) {
    setEndEditLocal(null);
    problem.edit(setPauseEdit, value);
  }

  function save(): boolean {
    // The real clock, not the shown second: an end that is past already must not be refused.
    const plan = planBreastEditSave(entry, view, now, new Date(readNow()));
    if ("problem" in plan) return problem.refuse(t(locale, plan.problem), plan.problem);
    const savedNote = parseNote(note);
    const saved =
      plan.how === "rewrite"
        ? commit((state, at) => rewriteBreast(state, entry.id, { ...view.times, note: savedNote }, at))
        : commit((state, at) =>
            saveFeed(
              state,
              entry.id,
              running
                ? { note: savedNote, startedAt: view.startedAt }
                : { note: savedNote, startedAt: view.startedAt, pauseMs },
              at,
            ),
          );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone="naptap-kind-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "orb.breast")}
      subtitle={subtitle}
      hero={durationLabel(leftMs + rightMs, running, locale)}
      running={running}
      dirty={note !== entry.note || view.timesChanged}
      problem={(pauseRefused ? null : problem.text) ?? (view.endTooEarly ? t(locale, "form.breastEndEarly") : null)}
      locale={locale}
      save={save}
      quietSave={view.phase.phase === "paused"}
      remove={() => commit((state) => deleteEntry(state, entry.id)).ok}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        <>
          {/* Stopping the running side ends the feed, so only a paused feed needs Terminar. */}
          {view.phase.phase === "paused" ? (
            <StopButton
              running={false}
              label={t(locale, "action.end")}
              onClick={() => commit((state, at) => stopBreast(state, entry.id, at))}
            />
          ) : null}
          {/* One feed runs at a time: with another open, the sides wait and say why. */}
          {otherOpen ? <DockNote text={t(locale, "form.feedRunningElsewhere")} /> : null}
          <div className="naptap-edit-sides" role="group" aria-label={t(locale, "orb.breast")}>
            {BREAST_SIDES.map((choice) => (
              <LogButton
                key={choice}
                className={`naptap-button${side === choice ? " is-on" : ""}`}
                data-side={choice}
                glyph={running && side === choice ? "stop" : "start"}
                running={Boolean(running && side === choice)}
                disabled={otherOpen}
                onClick={() => {
                  // The running side's button flips to start once it stops, and the other's to stop.
                  if (!allowTap(choice, side === choice ? "stop" : "start")) return;
                  commit((state, at) =>
                    side === choice
                      ? stopBreast(state, entry.id, at)
                      : continueSide(state, entry.id, choice, at),
                  );
                }}
              >
                {sideLabel(locale, choice, side, entry.endedAt !== null)}
              </LogButton>
            ))}
          </div>
        </>
      }
    >
      <Card>
        {finished ? (
          <>
            <DurationRow
              id="breast-left"
              label={t(locale, "breast.sideLeft")}
              valueMs={leftMs}
              locale={locale}
              onChange={(value) => editTime(setLeftEdit, value)}
            />
            <DurationRow
              id="breast-right"
              label={t(locale, "breast.sideRight")}
              valueMs={rightMs}
              locale={locale}
              onChange={(value) => editTime(setRightEdit, value)}
            />
          </>
        ) : (
          <>
            <Row label={t(locale, "breast.sideLeft")}>
              <span className="naptap-tabular">
                {sideDurationLabel(totals.left, side === "left", locale)}
              </span>
            </Row>
            <Row label={t(locale, "breast.sideRight")}>
              <span className="naptap-tabular">
                {sideDurationLabel(totals.right, side === "right", locale)}
              </span>
            </Row>
          </>
        )}
        {running ? null : (
          <DurationRow
            id="breast-pause"
            label={t(locale, "card.pause")}
            valueMs={pauseMs}
            locale={locale}
            onChange={editPause}
          />
        )}
        {pauseRefused ? (
          <p role="alert" className="naptap-edit-problem">
            {problem.text}
          </p>
        ) : null}
        <StampRow
          id="breast-start"
          label={t(locale, "card.started")}
          value={startedAtLocal}
          locale={locale}
          onChange={(value) => editTime(setStartedAtLocal, value)}
        />
        {finished ? (
          <StampRow
            id="breast-end"
            label={t(locale, "card.ended")}
            value={view.endLocal}
            locale={locale}
            onChange={(value) => problem.edit(setEndEditLocal, value)}
          />
        ) : null}
        <NoteRow locale={locale} value={note} onChange={(value) => problem.edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
