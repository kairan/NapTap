"use client";

import { useState, type FormEvent } from "react";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import {
  ActivityMark,
  AttachmentsRow,
  CribMark,
  DetailCard,
  DetailRow,
  EditHeading,
  GroupRow,
  LoggerShell,
  NotesBlock,
  PlusButton,
  SaveButton,
  StampField,
  StopPill,
  TrashButton,
  rowIcons,
} from "./edit-card";
import { t } from "./i18n.ts";
import {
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

function keepStoredInstant(local: string, storedIso: string): string {
  const parsed = fromDatetimeLocal(local);
  if (!parsed) return storedIso;
  if (toDatetimeLocal(new Date(storedIso)) === local) return storedIso;
  return parsed.toISOString();
}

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

  const running = sleep.endedAt === null;
  const startIso = keepStoredInstant(startedAtLocal, sleep.startedAt);
  const endIso = sleep.endedAt ? keepStoredInstant(endedAtLocal, sleep.endedAt) : null;
  const durationMs = running
    ? now - Date.parse(startIso)
    : Date.parse(endIso ?? sleep.endedAt!) - Date.parse(startIso);
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.ended")}: ${formatAgo(now - Date.parse(sleep.endedAt!), locale)}`;

  function stop() {
    commit((state) => stopSleep(state, sleep.id, nowDate));
  }

  function trash() {
    const saved = commit((state) => deleteEntry(state, sleep.id));
    if (!saved) return;
    onClose();
  }

  function save(event: FormEvent) {
    event.preventDefault();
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
      return;
    }
    onClose();
  }

  return (
    <LoggerShell onClose={onClose}>
      <form className="flex min-h-full flex-col" onSubmit={save}>
        <ActivityMark color="#8fd15a" running={running}>
          <CribMark />
        </ActivityMark>
        <EditHeading
          title={t(locale, "sleep.title")}
          subtitle={subtitle}
          actions={
            <>
              {running ? <PlusButton /> : null}
              <TrashButton onClick={trash} />
            </>
          }
        />
        {running ? <StopPill label={t(locale, "timer.stop")} onClick={stop} /> : null}
        <DetailCard>
          <DetailRow icon={rowIcons.duration} label={t(locale, "card.duration")}>
            <span className="text-lg tabular-nums">{formatDuration(durationMs, locale)}</span>
          </DetailRow>
          {running ? null : (
            <DetailRow icon={rowIcons.pause} label={t(locale, "card.pause")}>
              <span className="underline decoration-white/80 underline-offset-4">
                {formatDuration(0, locale)}
              </span>
            </DetailRow>
          )}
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
          <GroupRow locale={locale} />
          <NotesBlock
            locale={locale}
            value={note}
            counter={noteCounterLabel(note.length)}
            onChange={(value) => setNote(value.slice(0, NOTE_MAX_LENGTH))}
          />
          <AttachmentsRow locale={locale} />
        </DetailCard>
        <SaveButton label={t(locale, "timer.save")} />
      </form>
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
  const sleep = entryId
    ? (store.entries.find(
        (entry): entry is SleepEntry => entry.id === entryId && entry.kind === "sleep",
      ) ?? null)
    : openSleep(store);

  function start() {
    commit((state) => startSleep(state, nowDate));
  }

  if (!sleep) {
    return (
      <LoggerShell onClose={onClose}>
        {entryId ? null : (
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
        )}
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
