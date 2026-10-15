"use client";

import { useState } from "react";
import { ActivityGlyph, EVENT_ICON } from "./activity-glyph";
import { ICON_LABEL, useEventTypeDraft } from "./event-type-draft.ts";
import { t } from "./i18n.ts";
import { EVENT_TYPE_NAME_MAX } from "./log.ts";
import { Card, EditFrame } from "./sky-form.tsx";
import { useDaybook } from "./store.tsx";
import { EVENT_ICONS } from "./types.ts";

/**
 * The Sky page for defining a new event type: a name, an icon and whether it runs a timer.
 * The rules and the writes are useEventTypeDraft, the same as the classic screen at `/`.
 */
export function SkyEventTypeScreen({ onClose }: { onClose: () => void }) {
  const { store } = useDaybook();
  const locale = store.locale;
  const draft = useEventTypeDraft();
  const { name, icon, timed, trimmed, atLimit, duplicate } = draft;
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const removing = store.eventTypes.find((type) => type.id === removeId);

  function edit(change: () => void) {
    change();
    setFailed(false);
  }

  function save(): boolean {
    const saved = draft.save();
    if (!saved) setFailed(true);
    return saved;
  }

  function confirmRemove() {
    if (!removeId || !draft.remove(removeId)) return;
    setRemoveId(null);
    setFailed(false);
  }

  const problem = duplicate
    ? t(locale, "eventType.duplicate")
    : failed
      ? t(locale, "notice.saveFailedRetry")
      : null;

  return (
    <EditFrame
      tone="sky-k-custom"
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={t(locale, "eventType.title")}
      dirty={trimmed.length > 0}
      problem={problem}
      locale={locale}
      save={atLimit ? null : save}
      saveDisabled={!trimmed || duplicate}
      remove={null}
      confirmRemoveOther={
        removeId && removing
          ? {
              title: t(locale, "eventType.removeConfirm"),
              onKeep: () => setRemoveId(null),
              onRemove: confirmRemove,
            }
          : null
      }
      onClose={onClose}
      after={
        store.eventTypes.length > 0 ? (
          <section className="sky-et-list" aria-labelledby="sky-et-list-title">
            <h2 id="sky-et-list-title" className="sky-et-list-title">
              {t(locale, "eventType.existing")}
            </h2>
            <ul className="sky-glass sky-ed-card">
              {store.eventTypes.map((type) => (
                <li key={type.id} className="sky-ed-row sky-et-item">
                  <span className="sky-et-tile">
                    <ActivityGlyph kind="custom" icon={type.icon} size="row" />
                  </span>
                  <span className="sky-et-name">
                    <span className="sky-et-title">{type.name}</span>
                    {type.timed ? (
                      <span className="sky-muted sky-et-sub">{t(locale, "eventType.timer")}</span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    className="sky-et-remove"
                    aria-label={`${t(locale, "eventType.remove")} ${type.name}`}
                    onClick={() => setRemoveId(type.id)}
                  >
                    {t(locale, "eventType.remove")}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null
      }
    >
      {atLimit ? (
        <p className="sky-glass sky-et-limit" role="status">
          {t(locale, "eventType.limit")}
        </p>
      ) : (
        <Card>
          <div className="sky-ed-row">
            <label className="sky-ed-label" htmlFor="event-type-name">
              {t(locale, "eventType.name")}
            </label>
            <input
              id="event-type-name"
              data-field="event-type-name"
              className="sky-ed-input"
              value={name}
              maxLength={EVENT_TYPE_NAME_MAX}
              autoComplete="off"
              onChange={(event) => edit(() => draft.setName(event.target.value))}
            />
          </div>
          <div className="sky-et-pick">
            <span className="sky-ed-label" id="sky-et-icon-label">
              {t(locale, "eventType.iconLabel")}
            </span>
            <div className="sky-et-icons" role="group" aria-labelledby="sky-et-icon-label">
              {EVENT_ICONS.map((choice) => {
                const Icon = EVENT_ICON[choice];
                return (
                  <button
                    key={choice}
                    type="button"
                    className="sky-et-icon"
                    data-icon={choice}
                    aria-label={t(locale, ICON_LABEL[choice])}
                    aria-pressed={icon === choice}
                    onClick={() => edit(() => draft.setIcon(choice))}
                  >
                    <Icon aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={timed}
            data-action="event-type-timer"
            className="sky-ed-row sky-et-switch"
            onClick={() => edit(() => draft.setTimed(!timed))}
          >
            <span className="sky-ed-label">{t(locale, "eventType.timer")}</span>
            <span className="sky-et-track" aria-hidden="true">
              <span className="sky-et-thumb" />
            </span>
          </button>
        </Card>
      )}
    </EditFrame>
  );
}
