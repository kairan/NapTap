"use client";

import { useState, type FormEvent } from "react";
import { ActivityGlyph } from "./activity-glyph";
import { DeleteConfirm, DiscardConfirm, LoggerShell, SaveButton } from "./edit-card";
import { t, type MessageKey } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import { EVENT_TYPE_NAME_MAX, MAX_EVENT_TYPES, addEventType, removeEventType } from "./log.ts";
import { EVENT_ICONS, type EventIcon } from "./types.ts";
import { useDaybook } from "./store.tsx";

const ICON_LABEL: Record<EventIcon, MessageKey> = {
  bottle: "eventType.icon.bottle",
  bath: "eventType.icon.bath",
  baby: "eventType.icon.baby",
  solids: "eventType.icon.solids",
  star: "eventType.icon.star",
  spark: "eventType.icon.spark",
};

export function EventTypeScreen({ onClose }: { onClose: () => void }) {
  const { store, commit } = useDaybook();
  const locale = store.locale;
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<EventIcon>("bottle");
  const [timed, setTimed] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const trimmed = name.trim();
  const atLimit = store.eventTypes.length >= MAX_EVENT_TYPES;
  const duplicate =
    trimmed.length > 0 &&
    store.eventTypes.some(
      (type) => type.name.localeCompare(trimmed, undefined, { sensitivity: "accent" }) === 0,
    );

  function requestClose() {
    closeLogger({
      confirms: [
        { open: removeId !== null, dismiss: () => setRemoveId(null) },
        { open: confirmDiscard, dismiss: () => setConfirmDiscard(false) },
      ],
      dirty: trimmed.length > 0,
      askDiscard: () => setConfirmDiscard(true),
      close: onClose,
    });
  }

  function saveType(): boolean {
    if (!trimmed || duplicate || atLimit) return false;
    return commit((state) => addEventType(state, { name: trimmed, icon, timed }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!saveType()) return;
    setName("");
    setConfirmDiscard(false);
    onClose();
  }

  function requestRemove(id: string) {
    setRemoveId(id);
  }

  function confirmRemove() {
    if (!removeId) return;
    afterSuccessfulSave(commit((state) => removeEventType(state, removeId)), () => {
      setRemoveId(null);
    });
  }

  return (
    <LoggerShell onClose={requestClose}>
      <form className="flex min-h-full flex-col" onSubmit={save}>
        <h1 className="text-2xl font-semibold tracking-tight">{t(locale, "eventType.title")}</h1>
        {atLimit ? (
          <p className="mt-3 text-sm text-white/70">{t(locale, "eventType.limit")}</p>
        ) : (
          <>
            <label className="mt-6 flex flex-col gap-2 text-sm text-white/80" htmlFor="event-type-name">
              {t(locale, "eventType.name")}
              <input
                id="event-type-name"
                value={name}
                maxLength={EVENT_TYPE_NAME_MAX}
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
                className="rounded-lg bg-[#1b1f26] px-3 py-2 text-base text-white outline-none"
              />
            </label>
            {duplicate ? (
              <p className="mt-2 text-sm text-[#ff8d7a]">{t(locale, "eventType.duplicate")}</p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-3">
              {EVENT_ICONS.map((choice) => {
                const selected = icon === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-label={t(locale, ICON_LABEL[choice])}
                    aria-pressed={selected}
                    className={`rounded-full outline-none ${
                      selected ? "ring-2 ring-white ring-offset-2 ring-offset-[#14171c]" : ""
                    }`}
                    onClick={() => setIcon(choice)}
                  >
                    <ActivityGlyph kind="custom" icon={choice} size="circle" />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={timed}
              data-action="event-type-timer"
              className="mt-5 flex w-full items-center justify-between gap-3 text-left text-sm text-white/80"
              onClick={() => setTimed((current) => !current)}
            >
              <span>{t(locale, "eventType.timer")}</span>
              <span
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  timed ? "bg-[#3b8fd4]" : "bg-white/20"
                }`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white transition-transform ${
                    timed ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
            <SaveButton label={t(locale, "timer.save")} disabled={!trimmed || duplicate} />
          </>
        )}
        {store.eventTypes.length > 0 ? (
          <ul className="mt-8 flex flex-col gap-2">
            {store.eventTypes.map((type) => (
              <li key={type.id} className="flex items-center gap-3">
                <ActivityGlyph kind="custom" icon={type.icon} size="row" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {type.name}
                  {type.timed ? (
                    <span className="ml-2 text-white/45">{t(locale, "eventType.timer")}</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  className="text-sm text-white/70 underline-offset-4 hover:underline"
                  aria-label={`${t(locale, "eventType.remove")} ${type.name}`}
                  onClick={() => requestRemove(type.id)}
                >
                  {t(locale, "eventType.remove")}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>
      <DiscardConfirm
        locale={locale}
        open={confirmDiscard}
        onDiscard={onClose}
        onSave={() => {
          if (!saveType()) {
            setConfirmDiscard(false);
            return;
          }
          setName("");
          setConfirmDiscard(false);
          onClose();
        }}
      />
      <DeleteConfirm
        locale={locale}
        open={removeId !== null}
        title={t(locale, "eventType.removeConfirm")}
        onKeep={() => setRemoveId(null)}
        onRemove={confirmRemove}
      />
    </LoggerShell>
  );
}
