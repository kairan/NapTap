"use client";

import { Bell, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { reminderFor, targetKey, type ReminderTarget } from "@/naptap/domain/reminders.ts";
import type { EventType } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { EditFrame, GonePage } from "@/naptap/logger/edit-frame.tsx";
import { useLog } from "@/naptap/storage/store.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { idle } from "@/naptap/domain/remote.ts";
import { useRemindersState } from "@/reminders/reminders-context.tsx";
import type { Reminders } from "@/reminders/use-reminders.ts";
import { reminderCardView, reminderRowItems } from "./reminder-view.ts";
import { ReminderTypeForm } from "./reminder-type-form.tsx";

const FALLBACK_REMINDERS: Reminders = {
  status: "unsupported",
  sync: idle,
  busy: false,
  failed: false,
  turnOn: async () => {},
  turnOff: async () => {},
};

/**
 * The Lembretes page: notification status on this phone, and one row per activity or custom type.
 * Tapping a row opens that type's reminder form; Back returns here, or to Hoje.
 */
export function RemindersScreen({
  onClose,
  initialTarget = null,
}: {
  onClose: () => void;
  initialTarget?: ReminderTarget | null;
}) {
  const { store } = useLog();
  const locale = store.locale;
  const typesTitleId = useId();
  const reminders = useRemindersState() ?? FALLBACK_REMINDERS;
  const [editing, setEditing] = useState<ReminderTarget | null>(initialTarget);
  const currentCustom =
    editing?.kind === "custom" ? (store.eventTypes.find((type) => type.id === editing.typeId) ?? null) : null;
  // Keeps the last-seen custom type so GonePage can name it if another tab removes it while open.
  const [lastCustom, setLastCustom] = useState<EventType | null>(currentCustom);
  if (currentCustom && currentCustom !== lastCustom) setLastCustom(currentCustom);

  const closeForm = initialTarget ? onClose : () => setEditing(null);

  if (editing) {
    if (editing.kind === "custom" && !currentCustom) {
      return (
        <GonePage
          what="type"
          entry={null}
          type={lastCustom}
          eventTypes={store.eventTypes}
          locale={locale}
          onClose={closeForm}
        />
      );
    }
    return (
      <div className="naptap-reminders-view naptap-sheet-in">
        <ReminderTypeForm
          key={targetKey(editing)}
          target={editing}
          custom={currentCustom}
          saved={reminderFor(store.reminders, editing)}
          onClose={closeForm}
        />
      </div>
    );
  }

  const card = reminderCardView(reminders, store.reminders.length, locale);
  const rows = reminderRowItems(store.reminders, store.eventTypes, locale);

  return (
    <EditFrame
      tone="naptap-reminders-tone"
      glyph={<Bell aria-hidden="true" size={28} />}
      title={t(locale, "reminder.title")}
      subtitle={t(locale, "reminder.thisPhone")}
      dirty={false}
      locale={locale}
      save={null}
      remove={null}
      onClose={onClose}
    >
      <div className="naptap-glass naptap-edit-card naptap-reminders-status" data-testid="naptap-reminders-status">
        <p className="naptap-reminders-desc">{card.description}</p>
        {card.action ? (
          <button
            type="button"
            className={`naptap-button${card.action.primary ? " naptap-button-primary" : ""}`}
            data-action={card.action.kind === "on" ? "reminders-turn-on" : "reminders-turn-off"}
            disabled={card.action.disabled}
            onClick={() => void (card.action?.kind === "on" ? reminders.turnOn() : reminders.turnOff())}
          >
            {card.action.label}
          </button>
        ) : null}
        {card.problem ? (
          <div className="naptap-reminders-alert">
            <p role="alert" className="naptap-reminders-problem">
              {card.problem.text}
            </p>
            {card.problem.retry ? (
              <button
                type="button"
                className="naptap-button"
                data-action="reminders-retry"
                onClick={card.problem.retry}
              >
                {t(locale, "reminder.retry")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <section className="naptap-reminders-list" aria-labelledby={typesTitleId}>
        <h2 id={typesTitleId} className="naptap-reminders-list-title">
          {t(locale, "reminder.types")}
        </h2>
        <ul className="naptap-glass naptap-edit-card">
          {rows.map((item) => {
            const tileTone = item.custom
              ? `naptap-kind-custom${colorClass(item.custom)}`
              : `naptap-kind-${item.target.kind}`;
            return (
              <li key={item.key} className="naptap-edit-row naptap-reminders-row">
                <button
                  type="button"
                  className="naptap-reminders-open"
                  data-reminder-target={item.key}
                  onClick={() => {
                    setLastCustom(item.custom);
                    setEditing(item.target);
                  }}
                >
                  <span className={`naptap-reminders-row-tile ${tileTone}`} aria-hidden="true">
                    {item.custom ? (
                      <ActivityGlyph kind="custom" icon={item.custom.icon} size="row" />
                    ) : (
                      <ActivityGlyph kind={item.target.kind === "custom" ? "sleep" : item.target.kind} size="row" />
                    )}
                  </span>
                  <span className="naptap-reminders-copy">
                    <span className="naptap-reminders-name">{item.name}</span>
                    <span
                      className={`naptap-reminders-summary naptap-tabular${item.hasReminder ? "" : " naptap-muted"}`}
                    >
                      {item.summary}
                    </span>
                  </span>
                  <ChevronRight className="naptap-reminders-chevron" aria-hidden="true" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </EditFrame>
  );
}
