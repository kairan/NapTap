"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { ActivityGlyph, EVENT_ICON } from "@/naptap/ui/activity-glyph";
import { colorClass, colorLabel } from "@/naptap/ui/event-color.ts";
import { ICON_LABEL, useEventTypeDraft } from "./event-type-draft.ts";
import { ConfirmSheet } from "@/naptap/ui/confirm-sheet.tsx";
import { fill, t } from "@/naptap/i18n.ts";
import { EVENT_TYPE_NAME_MAX } from "@/naptap/domain/log/event-types.ts";
import { EditFrame } from "@/naptap/logger/edit-frame.tsx";
import { Card } from "@/naptap/logger/rows.tsx";
import { useLog } from "@/naptap/storage/store.tsx";
import { PickerSheet } from "@/naptap/ui/picker-sheet.tsx";
import { EVENT_COLORS, EVENT_ICONS, type EventColor, type EventType } from "@/naptap/domain/types.ts";

/**
 * The page for defining a new event type: a name, an icon and a colour (each chosen in a sheet),
 * whether its entries carry an amount, and whether it runs a timer. A tap on a type in the list
 * below opens the same form over that type, to change any of it; Voltar comes back to the new one.
 * The rules and the writes are useEventTypeDraft.
 */
export function EventTypeScreen({ onClose }: { onClose: () => void }) {
  const { store } = useLog();
  const [editingId, setEditingId] = useState<string | null>(null);
  // Removed in another tab: the page goes back to the new type.
  const editing = store.eventTypes.find((type) => type.id === editingId) ?? null;
  return (
    <EventTypeForm
      key={editing?.id ?? "new"}
      editing={editing}
      onClose={editing ? () => setEditingId(null) : onClose}
      onEdit={setEditingId}
    />
  );
}

function EventTypeForm({
  editing,
  onClose,
  onEdit,
}: {
  editing: EventType | null;
  onClose: () => void;
  onEdit: (id: string) => void;
}) {
  const { store } = useLog();
  const locale = store.locale;
  const draft = useEventTypeDraft(editing);
  const { name, icon, color, amount, timed, trimmed, atLimit, duplicate, changed, timerRunning, cost } =
    draft;
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);
  const [askRewrite, setAskRewrite] = useState(false);
  // A listed type tapped while the new type has a name: opening it would drop that draft.
  const [askOpen, setAskOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState<"icon" | "color" | null>(null);
  const removing = store.eventTypes.find((type) => type.id === removeId);

  function edit(change: () => void) {
    change();
    setFailed(false);
  }

  function save(): boolean {
    // The discard sheet's Guardar reaches here past the disabled button: the problem line says why.
    if (timerRunning) return false;
    // Nothing to save yet (no name, or another type's): Guardar is disabled for the same reason.
    if (!trimmed || duplicate) return false;
    // Taking amounts off logged entries is asked first; the sheet's Guardar saves.
    if (cost > 0 && changed) {
      setAskRewrite(true);
      return false;
    }
    const saved = draft.save();
    if (!saved) setFailed(true);
    return saved;
  }

  function confirmRewrite() {
    setAskRewrite(false);
    if (draft.save()) onClose();
    else setFailed(true);
  }

  function confirmRemove() {
    if (!removeId) return;
    // The sheet stays open on a failed write and says so: it covers the shell's notice.
    if (!draft.remove(removeId)) return setRemoveFailed(true);
    setRemoveFailed(false);
    setRemoveId(null);
    setFailed(false);
  }

  function swatch(choice: EventColor) {
    return (
      <button
        key={choice}
        type="button"
        className={`naptap-event-type-color${colorClass({ color: choice })}`}
        data-color={choice}
        aria-label={colorLabel(locale, choice)}
        aria-pressed={color === choice}
        onClick={() => {
          edit(() => draft.setColor(choice));
          setPicking(null);
        }}
      >
        <span className="naptap-event-type-dot" aria-hidden="true" />
      </button>
    );
  }

  const problem = duplicate
    ? t(locale, "eventType.duplicate")
    : timerRunning
      ? t(locale, "eventType.timerRunning")
      : failed
        ? t(locale, "notice.saveFailedRetry")
        : null;

  return (
    <EditFrame
      tone={`naptap-kind-custom${colorClass({ color })}`}
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={t(locale, editing ? "eventType.editTitle" : "eventType.title")}
      dirty={changed}
      problem={problem}
      locale={locale}
      save={atLimit ? null : save}
      saveDisabled={!trimmed || duplicate || timerRunning}
      remove={editing ? () => draft.remove(editing.id) : null}
      removeTitle={t(locale, "eventType.removeConfirm")}
      confirmRemoveOther={
        removeId && removing
          ? {
              title: t(locale, "eventType.removeConfirm"),
              onKeep: () => {
                setRemoveFailed(false);
                setRemoveId(null);
              },
              onRemove: confirmRemove,
              problem: removeFailed ? t(locale, "notice.saveFailedRetry") : null,
            }
          : null
      }
      onClose={onClose}
      after={
        !editing && store.eventTypes.length > 0 ? (
          <section className="naptap-event-type-list" aria-labelledby="naptap-event-type-list-title">
            <h2 id="naptap-event-type-list-title" className="naptap-event-type-list-title">
              {t(locale, "eventType.existing")}
            </h2>
            <ul className="naptap-glass naptap-edit-card">
              {store.eventTypes.map((type) => (
                <li key={type.id} className="naptap-edit-row naptap-event-type-item">
                  <button
                    type="button"
                    className="naptap-event-type-open"
                    data-action="event-type-edit"
                    aria-label={`${t(locale, "eventType.edit")} ${type.name}`}
                    onClick={() => (changed ? setAskOpen(type.id) : onEdit(type.id))}
                  >
                    <span className={`naptap-event-type-tile${colorClass(type)}`}>
                      <ActivityGlyph kind="custom" icon={type.icon} size="row" />
                    </span>
                    <span className="naptap-event-type-name">
                      <span className="naptap-event-type-title">{type.name}</span>
                      {type.timed ? (
                        <span className="naptap-muted naptap-event-type-sub">{t(locale, "eventType.timer")}</span>
                      ) : null}
                    </span>
                    <ChevronRight className="naptap-event-type-chevron" aria-hidden="true" size={18} />
                  </button>
                  <button
                    type="button"
                    className="naptap-event-type-remove"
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
        <p className="naptap-glass naptap-event-type-limit" role="status">
          {t(locale, "eventType.limit")}
        </p>
      ) : (
        <Card>
          <div className="naptap-edit-row">
            <label className="naptap-edit-label" htmlFor="event-type-name">
              {t(locale, "eventType.name")}
            </label>
            <input
              id="event-type-name"
              data-field="event-type-name"
              className="naptap-edit-input"
              value={name}
              maxLength={EVENT_TYPE_NAME_MAX}
              autoComplete="off"
              onChange={(event) => edit(() => draft.setName(event.target.value))}
            />
          </div>
          <button
            type="button"
            className="naptap-edit-row naptap-event-type-pick-row"
            data-action="event-type-icon"
            aria-haspopup="dialog"
            onClick={() => setPicking("icon")}
          >
            <span className="naptap-edit-label">{t(locale, "eventType.iconLabel")}</span>
            <span className={`naptap-event-type-current naptap-kind-custom${colorClass({ color })}`}>
              <ActivityGlyph kind="custom" icon={icon} size="row" />
              <span className="sr-only">{t(locale, ICON_LABEL[icon])}</span>
            </span>
          </button>
          <button
            type="button"
            className="naptap-edit-row naptap-event-type-pick-row"
            data-action="event-type-color"
            aria-haspopup="dialog"
            onClick={() => setPicking("color")}
          >
            <span className="naptap-edit-label">{t(locale, "eventType.colorLabel")}</span>
            <span className={`naptap-event-type-current${colorClass({ color })}`}>
              <span className="naptap-event-type-dot" aria-hidden="true" />
              <span className="sr-only">{colorLabel(locale, color)}</span>
            </span>
          </button>
          <Switch
            action="event-type-amount"
            label={t(locale, "eventType.amount")}
            on={amount}
            onToggle={() => edit(() => draft.setAmount(!amount))}
          />
          <Switch
            action="event-type-timer"
            label={t(locale, "eventType.timer")}
            on={timed}
            onToggle={() => edit(() => draft.setTimed(!timed))}
          />
        </Card>
      )}
      {picking === "icon" ? (
        <PickerSheet name="event-icon" title={t(locale, "eventType.iconPick")} onClose={() => setPicking(null)}>
          <div className="naptap-event-type-icons" role="group" aria-label={t(locale, "eventType.iconLabel")}>
            {EVENT_ICONS.map((choice) => {
              const Icon = EVENT_ICON[choice];
              return (
                <button
                  key={choice}
                  type="button"
                  className={`naptap-event-type-icon${colorClass({ color })}`}
                  data-icon={choice}
                  aria-label={t(locale, ICON_LABEL[choice])}
                  aria-pressed={icon === choice}
                  onClick={() => {
                    edit(() => draft.setIcon(choice));
                    setPicking(null);
                  }}
                >
                  <Icon aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </PickerSheet>
      ) : null}
      {picking === "color" ? (
        <PickerSheet name="event-color" title={t(locale, "eventType.colorPick")} onClose={() => setPicking(null)}>
          <div className="naptap-event-type-colors" role="group" aria-label={t(locale, "eventType.colorLabel")}>
            {EVENT_COLORS.map(swatch)}
          </div>
        </PickerSheet>
      ) : null}
      {askOpen ? (
        <ConfirmSheet
          name="event-type-open"
          title={t(locale, "discard.title")}
          cancel={t(locale, "eventType.rewriteBack")}
          confirm={t(locale, "discard.discard")}
          // Leaving for the other type writes nothing, so nothing can fail here.
          problem={null}
          onCancel={() => setAskOpen(null)}
          onConfirm={() => onEdit(askOpen)}
        />
      ) : null}
      {askRewrite ? (
        <ConfirmSheet
          name="event-type-rewrite"
          title={fill(t(locale, cost === 1 ? "eventType.rewrite.one" : "eventType.rewrite.other"), {
            n: String(cost),
          })}
          cancel={t(locale, "eventType.rewriteBack")}
          confirm={t(locale, "timer.save")}
          // The sheet closes before the save; a failure shows on the form under it.
          problem={null}
          onCancel={() => setAskRewrite(false)}
          onConfirm={confirmRewrite}
        />
      ) : null}
    </EditFrame>
  );
}

function Switch({
  action,
  label,
  on,
  onToggle,
}: {
  action: string;
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      data-action={action}
      className="naptap-edit-row naptap-event-type-switch"
      onClick={onToggle}
    >
      <span className="naptap-edit-label">{label}</span>
      <span className="naptap-event-type-track" aria-hidden="true">
        <span className="naptap-event-type-thumb" />
      </span>
    </button>
  );
}
