"use client";

import { useState } from "react";
import { toDatetimeLocal } from "@/naptap/domain/time.ts";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { t } from "@/naptap/i18n.ts";
import { nextBreastSide } from "@/naptap/domain/next-side.ts";
import { breastTimesProblem, createCompletedBreast, openBreast, planBreast, startNewFeed } from "@/naptap/domain/log/breast.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import type { Side } from "@/naptap/domain/types.ts";
import { newBreastStartedAt } from "./breast-times.ts";
import { DockNote } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { EditEntryScreen } from "./edit-entry-screen.tsx";
import { Card, DurationRow, EndRow, NoteRow, Row, StampRow } from "./rows.tsx";
import { pastEnd } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useStartedId } from "./use-started-id.ts";
import { parseNote } from "./typed-text.ts";

const SIDES: readonly Side[] = ["left", "right"];

export function NewBreastForm({ onClose }: { onClose: () => void }) {
  const { store, now, readNow, commit } = useLog();
  const locale = store.locale;
  const running = openBreast(store);
  const { startedId, follow } = useStartedId(running?.id);
  // With a feed running when the page opened, the one typed here ends where that one started.
  const [endsBy] = useState(() => (running ? pastEnd(now, running) : null));
  const [leftMs, setLeftMs] = useState(0);
  const [rightMs, setRightMs] = useState(0);
  const [pauseMs, setPauseMs] = useState(0);
  // Until the parent picks a start, the feed ends now (or at `endsBy`): the start follows the lengths.
  const [startLocal, setStartLocal] = useState<string | null>(null);
  const [firstSide, setFirstSide] = useState<Side | null>(null);
  const [note, setNote] = useState("");
  const problem = useFormProblem();
  // A side hands over to the edit page, where the same side reads Parar.
  const allowTap = useFlipTap();

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  // The side that follows the last feed is the strong choice. The other stays one tap away.
  const primarySide = nextBreastSide(store.entries) ?? "left";
  // With time on both sides, the card asks which came first; it starts on the suggested side.
  const first = firstSide ?? primarySide;
  const lengthMs = leftMs + rightMs + pauseMs;
  const shownStart = startLocal ?? toDatetimeLocal(new Date((endsBy ?? now) - lengthMs));
  const fed = leftMs + rightMs > 0;
  const dirty = fed || pauseMs > 0 || startLocal !== null || note !== "";
  const draftStart = newBreastStartedAt(startLocal, lengthMs, endsBy ?? now);
  const shownEnd =
    fed && draftStart
      ? planBreast({ startedAt: draftStart, leftMs, rightMs, pauseMs }, [first], null).endedAt
      : null;

  function save(): boolean {
    const clock = readNow();
    const startedAt = newBreastStartedAt(startLocal, lengthMs, endsBy ?? clock);
    const times = { startedAt: startedAt ?? "", leftMs, rightMs, pauseMs };
    const refused = breastTimesProblem(times, new Date(clock));
    if (refused) return problem.refuse(t(locale, refused));
    const saved = commit((state, at) => createCompletedBreast(state, { ...times, note: parseNote(note), first }, at));
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone="naptap-kind-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "orb.breast")}
      dirty={dirty}
      problem={problem.text}
      locale={locale}
      save={save}
      quietSave={!running}
      remove={null}
      onClose={onClose}
      actions={
        running ? (
          <DockNote text={t(locale, "form.feedRunningNew")} />
        ) : (
          <div className="naptap-edit-sides">
            {SIDES.map((side) => (
              <LogButton
                key={side}
                className={side === primarySide ? "naptap-button naptap-button-primary" : "naptap-button"}
                data-side={side}
                glyph="start"
                onClick={() => {
                  problem.clear();
                  if (!allowTap(side, "start")) return;
                  follow(commit((state, at) => startNewFeed(state, side, at)));
                }}
              >
                {t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}
              </LogButton>
            ))}
          </div>
        )
      }
    >
      <Card>
        <DurationRow
          id="breast-left"
          label={t(locale, "breast.sideLeft")}
          valueMs={leftMs}
          locale={locale}
          onChange={(value) => problem.edit(setLeftMs, value)}
        />
        <DurationRow
          id="breast-right"
          label={t(locale, "breast.sideRight")}
          valueMs={rightMs}
          locale={locale}
          onChange={(value) => problem.edit(setRightMs, value)}
        />
        {leftMs > 0 && rightMs > 0 ? (
          <Row label={t(locale, "breast.firstSide")}>
            <span className="naptap-edit-pair" role="group" aria-label={t(locale, "breast.firstSide")}>
              {SIDES.map((side) => (
                <button
                  key={side}
                  type="button"
                  className="naptap-edit-chip naptap-edit-pick-one"
                  data-first={side}
                  aria-pressed={first === side}
                  onClick={() => problem.edit(setFirstSide, side)}
                >
                  {t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}
                </button>
              ))}
            </span>
          </Row>
        ) : null}
        <DurationRow
          id="breast-pause"
          label={t(locale, "card.pause")}
          valueMs={pauseMs}
          locale={locale}
          onChange={(value) => problem.edit(setPauseMs, value)}
        />
        <StampRow
          id="breast-start"
          label={t(locale, "card.started")}
          value={shownStart}
          locale={locale}
          onChange={(value) => problem.edit(setStartLocal, value)}
        />
        {shownEnd ? (
          <EndRow label={t(locale, "card.ended")} at={shownEnd} locale={locale} />
        ) : null}
        <NoteRow locale={locale} value={note} onChange={(value) => problem.edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
