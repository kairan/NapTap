"use client";

import { useState, type FormEvent } from "react";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "../lib/time.ts";
import {
  ActivityMark,
  CribMark,
  DeleteConfirm,
  DetailCard,
  DetailRow,
  DiscardConfirm,
  EditHeading,
  LoggerShell,
  NotesBlock,
  SaveButton,
  StampField,
  StopPill,
  TrashButton,
  rowIcons,
} from "./edit-card";
import { t } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import {
  createCompletedSleep,
  deleteEntry,
  openSleep,
  saveTimed,
  startSleep,
  stopSleep,
} from "./log.ts";
import type { Locale, SleepEntry } from "./types.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { formatAgo, formatDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";

function SleepRunningForm({
  sleep,
  locale,
  now,
  onClose,
}: {
  sleep: SleepEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(sleep.note);
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    toDatetimeLocal(new Date(sleep.startedAt)),
  );
  const [endedAtLocal, setEndedAtLocal] = useState(() =>
    sleep.endedAt ? toDatetimeLocal(new Date(sleep.endedAt)) : "",
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const initialStart = toDatetimeLocal(new Date(sleep.startedAt));
  const initialEnd = sleep.endedAt ? toDatetimeLocal(new Date(sleep.endedAt)) : "";
  const dirty =
    note !== sleep.note ||
    startedAtLocal !== initialStart ||
    endedAtLocal !== initialEnd;

  const running = sleep.endedAt === null;
  const startIso = keepStoredInstant(startedAtLocal, sleep.startedAt);
  const endIso = sleep.endedAt ? keepStoredInstant(endedAtLocal, sleep.endedAt) : null;
  const durationMs = running
    ? now - Date.parse(startIso)
    : Date.parse(endIso ?? sleep.endedAt!) - Date.parse(startIso);
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.ended")}: ${formatAgo(now - Date.parse(sleep.endedAt!), locale)}`;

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

  function stop() {
    commit((state) => stopSleep(state, sleep.id, nowDate));
  }

  function trash() {
    setConfirmDelete(true);
  }

  function removeSleep() {
    afterSuccessfulSave(commit((state) => deleteEntry(state, sleep.id)), () => {
      setConfirmDelete(false);
      onClose();
    });
  }

  function saveDraft(): boolean {
    const startedAt = keepStoredInstant(startedAtLocal, sleep.startedAt);
    const saved = commit((state) =>
      saveTimed(
        state,
        sleep.id,
        {
          note,
          startedAt,
          endedAt: sleep.endedAt
            ? keepStoredInstant(endedAtLocal, sleep.endedAt)
            : undefined,
        },
        nowDate,
      ),
    );
    if (!saved) {
      setStartedAtLocal(toDatetimeLocal(new Date(sleep.startedAt)));
      if (sleep.endedAt) setEndedAtLocal(toDatetimeLocal(new Date(sleep.endedAt)));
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

  return (
    <LoggerShell onClose={requestClose}>
      <form className="flex min-h-full flex-col" onSubmit={save}>
        <ActivityMark color="#8fd15a" running={running}>
          <CribMark />
        </ActivityMark>
        <EditHeading
          title={t(locale, "sleep.title")}
          subtitle={subtitle}
          actions={<TrashButton onClick={trash} />}
        />
        {running ? <StopPill label={t(locale, "timer.stop")} onClick={stop} /> : null}
        <DetailCard>
          <DetailRow icon={rowIcons.duration} label={t(locale, "card.duration")}>
            <span className="text-lg tabular-nums">{formatDuration(durationMs, locale)}</span>
          </DetailRow>
          <DetailRow icon={rowIcons.started} label={t(locale, "card.started")}>
            <StampField
              id="sleep-start"
              value={startedAtLocal}
              locale={locale}
              onChange={setStartedAtLocal}
            />
          </DetailRow>
          {running ? null : (
            <DetailRow icon={rowIcons.ended} label={t(locale, "card.ended")}>
              <StampField
                id="sleep-end"
                value={endedAtLocal}
                locale={locale}
                onChange={setEndedAtLocal}
              />
            </DetailRow>
          )}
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
        onRemove={removeSleep}
      />
    </LoggerShell>
  );
}

export function SleepScreen({
  entryId,
  onClose,
}: {
  entryId?: string;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const open = openSleep(store);
  const [heldId, setHeldId] = useState<string | undefined>(entryId);
  const [pastStart, setPastStart] = useState(() => toDatetimeLocal(nowDate));
  const [pastStartBaseline] = useState(pastStart);
  const [pastEnd, setPastEnd] = useState("");
  const [pastError, setPastError] = useState(false);
  const [confirmPastDiscard, setConfirmPastDiscard] = useState(false);
  if (!entryId && open && heldId !== open.id) {
    setHeldId(open.id);
  }
  const id = entryId ?? heldId ?? open?.id;
  const sleep = id
    ? (store.entries.find(
        (entry): entry is SleepEntry => entry.id === id && entry.kind === "sleep",
      ) ?? null)
    : null;

  function start() {
    commit((state) => startSleep(state, nowDate));
  }

  function commitPast(): boolean {
    const startedAt = fromDatetimeLocal(pastStart)?.toISOString();
    const endedAt = fromDatetimeLocal(pastEnd)?.toISOString();
    if (!startedAt || !endedAt) {
      setPastError(true);
      return false;
    }
    const saved = commit((state) =>
      createCompletedSleep(state, startedAt, endedAt, nowDate),
    );
    if (!saved) {
      setPastError(true);
      return false;
    }
    return true;
  }

  function savePast(event: FormEvent) {
    event.preventDefault();
    if (!commitPast()) return;
    onClose();
  }

  function savePastAndClose() {
    if (!commitPast()) {
      setConfirmPastDiscard(false);
      return;
    }
    onClose();
  }

  function requestPastClose() {
    closeLogger({
      confirms: [
        { open: confirmPastDiscard, dismiss: () => setConfirmPastDiscard(false) },
      ],
      dirty: pastStart !== pastStartBaseline || pastEnd !== "",
      askDiscard: () => setConfirmPastDiscard(true),
      close: onClose,
    });
  }

  if (!sleep) {
    return (
      <LoggerShell onClose={requestPastClose}>
        {entryId ? null : (
          <form className="flex min-h-full flex-col" onSubmit={savePast}>
            <div className="flex flex-1 flex-col items-center justify-center gap-6">
              <ActivityMark color="#8fd15a" running={false}>
                <CribMark />
              </ActivityMark>
              <h1 className="text-2xl font-semibold">{t(locale, "sleep.title")}</h1>
              <button
                type="button"
                onClick={start}
                className="rounded-full bg-[#73c44a] px-10 py-3 text-base font-medium text-white"
              >
                {t(locale, "timer.start")}
              </button>
            </div>
            <DetailCard>
              <DetailRow icon={rowIcons.started} label={t(locale, "card.started")}>
                <StampField
                  id="past-sleep-start"
                  value={pastStart}
                  locale={locale}
                  onChange={(value) => {
                    setPastStart(value);
                    setPastError(false);
                  }}
                />
              </DetailRow>
              <DetailRow icon={rowIcons.ended} label={t(locale, "card.ended")}>
                <StampField
                  id="past-sleep-end"
                  value={pastEnd}
                  locale={locale}
                  onChange={(value) => {
                    setPastEnd(value);
                    setPastError(false);
                  }}
                />
              </DetailRow>
            </DetailCard>
            {pastError ? (
              <p className="mt-3 text-center text-xs text-destructive" role="alert">
                {t(locale, "sleep.pastInvalid")}
              </p>
            ) : null}
            <SaveButton label={t(locale, "timer.save")} />
          </form>
        )}
        <DiscardConfirm
          locale={locale}
          open={confirmPastDiscard}
          onDiscard={onClose}
          onSave={savePastAndClose}
        />
      </LoggerShell>
    );
  }

  return (
    <SleepRunningForm
      key={`${sleep.id}-${sleep.endedAt ?? "open"}`}
      sleep={sleep}
      locale={locale}
      now={now}
      onClose={onClose}
    />
  );
}
