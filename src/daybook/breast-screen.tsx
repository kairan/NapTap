"use client";

import { Play } from "lucide-react";
import { useState, type FormEvent } from "react";
import { keepStoredInstant, toDatetimeLocal } from "../lib/time.ts";
import {
  ActivityMark,
  BreastMark,
  DeleteConfirm,
  DetailCard,
  DurationField,
  DetailRow,
  DiscardConfirm,
  EditHeading,
  LoggerShell,
  NotesBlock,
  SaveButton,
  StampField,
  TrashButton,
  rowIcons,
} from "./edit-card";
import { sideLetter, t } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import {
  activeSide,
  continueSide,
  deleteEntry,
  openBreast,
  pauseBreast,
  pauseDurationMs,
  saveTimed,
  sideTotals,
  startSide,
} from "./log.ts";
import type { BreastEntry, Locale, Side } from "./types.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { formatAgo, formatClock, formatDayStamp, formatDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";

function BreastSessionForm({
  breast,
  locale,
  now,
  onClose,
}: {
  breast: BreastEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(breast.note);
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    toDatetimeLocal(new Date(breast.startedAt)),
  );
  const [pauseEdit, setPauseEdit] = useState<{ key: string; ms: number } | null>(
    null,
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const running = activeSide(breast);
  const totals = sideTotals(breast, nowDate);
  const lastSide = breast.runs[breast.runs.length - 1]?.side;
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.started")}: ${formatAgo(now - Date.parse(breast.startedAt), locale)}`;
  const runsKey = breast.runs.map((run) => run.endedAt ?? "open").join("|");
  const frozenPauseMs = pauseDurationMs(breast, nowDate);
  const pauseMs = pauseEdit?.key === runsKey ? pauseEdit.ms : frozenPauseMs;
  const initialStart = toDatetimeLocal(new Date(breast.startedAt));
  const dirty =
    note !== breast.note ||
    startedAtLocal !== initialStart ||
    (pauseEdit?.key === runsKey && pauseEdit.ms !== frozenPauseMs);

  function requestClose() {
    closeLogger({
      confirms: [
        { open: confirmDelete, dismiss: () => setConfirmDelete(false) },
        { open: confirmDiscard, dismiss: () => setConfirmDiscard(false) },
      ],
      dirty,
      askDiscard: () => setConfirmDiscard(true),
      close: onClose,
    });
  }

  function onSide(side: Side) {
    if (running === side) {
      commit((state) => pauseBreast(state, breast.id, nowDate));
      return;
    }
    commit((state) => continueSide(state, breast.id, side, nowDate));
  }

  function trash() {
    setConfirmDelete(true);
  }

  function removeBreast() {
    afterSuccessfulSave(commit((state) => deleteEntry(state, breast.id)), () => {
      setConfirmDelete(false);
      onClose();
    });
  }

  function saveDraft(): boolean {
    const startedAt = keepStoredInstant(startedAtLocal, breast.startedAt);
    const saved = commit((state) =>
      saveTimed(
        state,
        breast.id,
        running ? { note, startedAt } : { note, startedAt, pauseMs },
        nowDate,
      ),
    );
    if (!saved) {
      setStartedAtLocal(toDatetimeLocal(new Date(breast.startedAt)));
      return false;
    }
    return true;
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!saveDraft()) return;
    onClose();
  }

  function saveAndClose() {
    if (!saveDraft()) {
      setConfirmDiscard(false);
      return;
    }
    onClose();
  }

  function sideText(side: Side): string {
    const letter = sideLetter(side, locale);
    if (!running) return t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight");
    const verb = running === side ? t(locale, "timer.stop") : t(locale, "timer.resume");
    return `(${letter}) ${verb}`;
  }

  return (
    <LoggerShell onClose={requestClose}>
      <form className="flex min-h-full flex-col" onSubmit={save}>
        <ActivityMark color="#f062b0" running={running !== null}>
          <BreastMark />
        </ActivityMark>
        <EditHeading
          title={t(locale, "breast.title")}
          subtitle={subtitle}
          actions={<TrashButton onClick={trash} />}
        />
        <div className="mb-5 grid grid-cols-2 gap-3">
          {(["left", "right"] as const).map((side) => {
            const filled = running ? running === side : lastSide === side;
            const stopping = running === side;
            return (
              <div key={side} className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSide(side)}
                  className={
                    filled
                      ? "flex w-full items-center justify-center gap-2 rounded-full bg-[#e8489a] px-3 py-3 text-sm font-medium text-white"
                      : "flex w-full items-center justify-center gap-2 rounded-full border-2 border-[#e8489a] px-3 py-3 text-sm font-medium text-white"
                  }
                >
                  {stopping ? <span className="size-2.5 rounded-[2px] bg-white" /> : null}
                  {!running || running === side ? null : <Play className="size-3.5 fill-current" aria-hidden="true" />}
                  {sideText(side)}
                </button>
                <span className="text-sm tabular-nums text-white/80">
                  {formatDuration(side === "left" ? totals.left : totals.right, locale)}
                </span>
              </div>
            );
          })}
        </div>
        <DetailCard>
          <DetailRow icon={rowIcons.duration} label={t(locale, "card.duration")}>
            <span className="text-lg tabular-nums">
              {formatDuration(totals.left + totals.right, locale)}
            </span>
          </DetailRow>
          {running ? null : (
            <DetailRow icon={rowIcons.pause} label={t(locale, "card.pause")}>
              <DurationField
                id="breast-pause"
                valueMs={pauseMs}
                locale={locale}
                onChange={(ms) => setPauseEdit({ key: runsKey, ms })}
              />
            </DetailRow>
          )}
          <DetailRow icon={rowIcons.started} label={t(locale, "card.started")}>
            <StampField
              id="breast-start"
              value={startedAtLocal}
              locale={locale}
              onChange={setStartedAtLocal}
            />
          </DetailRow>
          {breast.endedAt ? (
            <DetailRow icon={rowIcons.ended} label={t(locale, "card.ended")}>
              <EndedStamp at={breast.endedAt} locale={locale} />
            </DetailRow>
          ) : null}
          <NotesBlock
            locale={locale}
            value={note}
            counter={noteCounterLabel(note.length)}
            onChange={(value) => setNote(value.slice(0, NOTE_MAX_LENGTH))}
          />
        </DetailCard>
        <SaveButton label={t(locale, "timer.save")} />
      </form>
      <DiscardConfirm
        locale={locale}
        open={confirmDiscard}
        onDiscard={onClose}
        onSave={saveAndClose}
      />
      <DeleteConfirm
        locale={locale}
        open={confirmDelete}
        onKeep={() => setConfirmDelete(false)}
        onRemove={removeBreast}
      />
    </LoggerShell>
  );
}

function EndedStamp({ at, locale }: { at: string; locale: Locale }) {
  const date = new Date(at);
  return (
    <span className="inline-flex items-center gap-3">
      <span className="underline decoration-white/80 underline-offset-4">
        {formatDayStamp(date, locale)}
      </span>
      <span className="underline decoration-white/80 underline-offset-4">{formatClock(date)}</span>
    </span>
  );
}

export function BreastScreen({
  entryId,
  onClose,
}: {
  entryId?: string;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const breast = entryId
    ? (store.entries.find(
        (entry): entry is BreastEntry =>
          entry.id === entryId && entry.kind === "breast",
      ) ?? null)
    : openBreast(store);

  function startSideChoice(side: Side) {
    commit((state) => startSide(state, side, nowDate));
  }

  if (!breast) {
    return (
      <LoggerShell onClose={onClose}>
        {entryId ? null : (
          <div className="flex flex-1 flex-col items-center justify-center gap-6">
            <ActivityMark color="#f062b0" running={false}>
              <BreastMark />
            </ActivityMark>
            <h1 className="text-2xl font-semibold">{t(locale, "breast.title")}</h1>
            <div className="grid w-full grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => startSideChoice("left")}
                className="rounded-full bg-[#e8489a] px-3 py-3 text-sm font-medium text-white"
              >
                {t(locale, "breast.idleLeft")}
              </button>
              <button
                type="button"
                onClick={() => startSideChoice("right")}
                className="rounded-full border-2 border-[#e8489a] px-3 py-3 text-sm font-medium text-white"
              >
                {t(locale, "breast.idleRight")}
              </button>
            </div>
          </div>
        )}
      </LoggerShell>
    );
  }

  return (
    <BreastSessionForm
      key={breast.id}
      breast={breast}
      locale={locale}
      now={now}
      onClose={onClose}
    />
  );
}
