"use client";

import { useState, type FormEvent } from "react";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "../lib/time.ts";
import { EVENT_ICON, EVENT_ICON_COLOR } from "./activity-glyph";
import {
  ActivityMark,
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
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { t } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import {
  createCustomEntry,
  deleteEntry,
  saveCustomTimer,
  startCustomTimer,
  stopCustomTimer,
  updateCustomEntry,
} from "./log.ts";
import type { CustomEntry, DaybookEntry, EventIcon, Locale } from "./types.ts";
import { formatAgo, formatDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";

function isInstantCustom(entry: DaybookEntry): entry is Extract<CustomEntry, { mode: "instant" }> {
  return entry.kind === "custom" && entry.mode === "instant";
}

function isTimerCustom(entry: DaybookEntry): entry is Extract<CustomEntry, { mode: "timer" }> {
  return entry.kind === "custom" && entry.mode === "timer";
}

export function CustomEventScreen({
  typeId,
  entryId,
  onClose,
}: {
  typeId: string;
  entryId?: string;
  onClose: () => void;
}) {
  const { store } = useDaybook();
  const eventType = store.eventTypes.find((type) => type.id === typeId);
  const existing = entryId ? store.entries.find((entry) => entry.id === entryId) : undefined;
  if (!eventType) return null;
  const timer = (existing && isTimerCustom(existing)) || (!existing && eventType.timed);
  if (timer) {
    return <CustomTimerScreen typeId={typeId} entryId={entryId} onClose={onClose} />;
  }
  return <CustomInstantScreen typeId={typeId} entryId={entryId} onClose={onClose} />;
}

function CustomInstantScreen({
  typeId,
  entryId,
  onClose,
}: {
  typeId: string;
  entryId?: string;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const eventType = store.eventTypes.find((type) => type.id === typeId);
  const existing = entryId
    ? store.entries.find(
        (entry): entry is Extract<CustomEntry, { mode: "instant" }> =>
          entry.id === entryId && isInstantCustom(entry),
      )
    : undefined;
  const [atLocal, setAtLocal] = useState(() => {
    if (existing) return toDatetimeLocal(new Date(existing.at));
    return toDatetimeLocal(new Date(now));
  });
  const [note, setNote] = useState(() => existing?.note ?? "");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [initialAt] = useState(atLocal);
  const initialNote = existing?.note ?? "";
  const dirty = atLocal !== initialAt || note !== initialNote;
  const atDate = fromDatetimeLocal(atLocal);
  const subtitle = formatAgo(now - (atDate ? atDate.getTime() : now), locale);

  if (!eventType) return null;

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

  function saveDraft(): boolean {
    if (!eventType) return false;
    const parsed = fromDatetimeLocal(atLocal);
    const at = parsed ? parsed.toISOString() : new Date(now).toISOString();
    const nowDate = new Date(now);
    return commit((state) =>
      entryId
        ? updateCustomEntry(state, entryId, { at, note }, nowDate)
        : createCustomEntry(state, { typeId: eventType.id, at, note }, nowDate),
    );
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

  function trash() {
    if (!entryId) {
      onClose();
      return;
    }
    setConfirmDelete(true);
  }

  function removeEntry() {
    if (!entryId) return;
    afterSuccessfulSave(commit((state) => deleteEntry(state, entryId)), () => {
      setConfirmDelete(false);
      onClose();
    });
  }

  const Icon = EVENT_ICON[eventType.icon];

  return (
    <LoggerShell onClose={requestClose}>
      <form className="flex min-h-full flex-col" onSubmit={save}>
        <ActivityMark color={EVENT_ICON_COLOR[eventType.icon]} running={false}>
          <Icon className="size-12" aria-hidden="true" />
        </ActivityMark>
        <EditHeading
          title={eventType.name}
          subtitle={subtitle}
          actions={<TrashButton onClick={trash} />}
        />
        <DetailCard>
          <DetailRow icon={rowIcons.time} label={t(locale, "card.time")}>
            <StampField id="custom-at" value={atLocal} locale={locale} onChange={setAtLocal} />
          </DetailRow>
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
        onRemove={removeEntry}
      />
    </LoggerShell>
  );
}

function CustomTimerScreen({
  typeId,
  entryId,
  onClose,
}: {
  typeId: string;
  entryId?: string;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const eventType = store.eventTypes.find((type) => type.id === typeId);
  const open = store.entries.find(
    (entry): entry is Extract<CustomEntry, { mode: "timer" }> =>
      isTimerCustom(entry) && entry.typeId === typeId && entry.endedAt === null,
  );
  const [heldId, setHeldId] = useState<string | undefined>(entryId);
  const selectedId = entryId ?? heldId ?? open?.id;
  const selected = selectedId
    ? store.entries.find(
        (entry): entry is Extract<CustomEntry, { mode: "timer" }> =>
          entry.id === selectedId && isTimerCustom(entry),
      )
    : open;

  if (!eventType) return null;

  function start() {
    commit((state) => startCustomTimer(state, typeId, new Date(now)));
  }

  function holdId(id: string) {
    if (!entryId) setHeldId(id);
  }

  if (!selected) {
    const Icon = EVENT_ICON[eventType.icon];
    return (
      <LoggerShell onClose={onClose}>
        <div className="flex flex-1 flex-col items-center justify-center gap-6">
          <ActivityMark color={EVENT_ICON_COLOR[eventType.icon]} running={false}>
            <Icon className="size-12" aria-hidden="true" />
          </ActivityMark>
          <h1 className="text-2xl font-semibold">{eventType.name}</h1>
          <button
            type="button"
            data-action="start-custom-timer"
            onClick={start}
            className="rounded-full bg-[#73c44a] px-10 py-3 text-base font-medium text-white"
          >
            {t(locale, "timer.start")}
          </button>
        </div>
      </LoggerShell>
    );
  }

  return (
    <CustomTimerForm
      key={`${selected.id}-${selected.endedAt ?? "open"}`}
      entry={selected}
      typeName={eventType.name}
      color={EVENT_ICON_COLOR[eventType.icon]}
      icon={eventType.icon}
      locale={locale}
      now={now}
      onHoldId={holdId}
      onClose={onClose}
    />
  );
}

function CustomTimerForm({
  entry,
  typeName,
  color,
  icon,
  locale,
  now,
  onHoldId,
  onClose,
}: {
  entry: Extract<CustomEntry, { mode: "timer" }>;
  typeName: string;
  color: string;
  icon: EventIcon;
  locale: Locale;
  now: number;
  onHoldId: (id: string) => void;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(entry.note);
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    toDatetimeLocal(new Date(entry.startedAt)),
  );
  const [endedAtLocal, setEndedAtLocal] = useState(() =>
    entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "",
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const initialStart = toDatetimeLocal(new Date(entry.startedAt));
  const initialEnd = entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "";
  const dirty = note !== entry.note || startedAtLocal !== initialStart || endedAtLocal !== initialEnd;
  const running = entry.endedAt === null;
  const startIso = keepStoredInstant(startedAtLocal, entry.startedAt);
  const endIso = entry.endedAt ? keepStoredInstant(endedAtLocal, entry.endedAt) : null;
  const durationMs = running
    ? now - Date.parse(startIso)
    : Date.parse(endIso ?? entry.endedAt!) - Date.parse(startIso);
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.ended")}: ${formatAgo(now - Date.parse(entry.endedAt!), locale)}`;
  const Icon = EVENT_ICON[icon];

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
    onHoldId(entry.id);
    commit((state) => stopCustomTimer(state, entry.id, nowDate));
  }

  function trash() {
    setConfirmDelete(true);
  }

  function removeEntry() {
    afterSuccessfulSave(commit((state) => deleteEntry(state, entry.id)), () => {
      setConfirmDelete(false);
      onClose();
    });
  }

  function saveDraft(): boolean {
    const startedAt = keepStoredInstant(startedAtLocal, entry.startedAt);
    return commit((state) =>
      saveCustomTimer(
        state,
        entry.id,
        {
          note,
          startedAt,
          endedAt: entry.endedAt ? keepStoredInstant(endedAtLocal, entry.endedAt) : undefined,
        },
        nowDate,
      ),
    );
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
        <ActivityMark color={color} running={running}>
          <Icon className="size-12" aria-hidden="true" />
        </ActivityMark>
        <EditHeading
          title={typeName}
          subtitle={subtitle}
          actions={<TrashButton onClick={trash} />}
        />
        {running ? <StopPill label={t(locale, "timer.stop")} onClick={stop} /> : null}
        <DetailCard>
          <DetailRow icon={rowIcons.duration} label={t(locale, "card.duration")}>
            <span className="text-lg tabular-nums">{formatDuration(Math.max(0, durationMs), locale)}</span>
          </DetailRow>
          <DetailRow icon={rowIcons.started} label={t(locale, "card.started")}>
            <StampField
              id="custom-timer-start"
              value={startedAtLocal}
              locale={locale}
              onChange={setStartedAtLocal}
            />
          </DetailRow>
          {running ? null : (
            <DetailRow icon={rowIcons.ended} label={t(locale, "card.ended")}>
              <StampField
                id="custom-timer-end"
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
        onRemove={removeEntry}
      />
    </LoggerShell>
  );
}
