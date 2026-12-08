"use client";

import { BellRing, X } from "lucide-react";
import type { ReminderTarget } from "@/naptap/domain/reminders.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import type { DueReminderItem } from "@/naptap/reminders/reminder-view.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";

/**
 * The Lembretes card on Hoje, directly above the day's history list: shows reminders whose time
 * has already passed without a newer entry, with one-tap dismiss and tap-to-open its settings.
 * Renders nothing when no reminder is due.
 */
export function DueRemindersCard({
  locale,
  items,
  onOpen,
  onDismiss,
}: {
  locale: Locale;
  items: readonly DueReminderItem[];
  onOpen: (target: ReminderTarget) => void;
  onDismiss: (key: string, dueAtMs: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section
      className="naptap-glass naptap-list naptap-due-list"
      aria-labelledby="naptap-due-title"
      data-testid="naptap-due-reminders"
    >
      <h2 id="naptap-due-title" className="naptap-due-title">
        {t(locale, "reminder.title")}
      </h2>
      {items.map((item) => {
        const tone = item.custom
          ? `naptap-kind-custom${colorClass(item.custom)}`
          : `naptap-kind-${item.target.kind}`;
        return (
          <div key={item.key} className={`naptap-item ${tone}`}>
            <button
              type="button"
              className="naptap-item-open"
              data-due-target={item.key}
              onClick={() => onOpen(item.target)}
            >
              <span className="naptap-item-icon">
                {item.custom ? (
                  <ActivityGlyph kind="custom" icon={item.custom.icon} size="row" />
                ) : (
                  <ActivityGlyph kind={item.target.kind === "custom" ? "sleep" : item.target.kind} size="row" />
                )}
              </span>
              <span className="naptap-item-grow">
                <span className="naptap-item-title">{item.name}</span>
                <small className="naptap-due-ago naptap-tabular">
                  <BellRing aria-hidden="true" size={12} />
                  {item.ago}
                </small>
              </span>
            </button>
            <button
              type="button"
              className="naptap-due-dismiss"
              data-action="dismiss-reminder"
              aria-label={fill(t(locale, "reminder.dismiss"), { name: item.name })}
              onClick={() => onDismiss(item.key, item.dueAtMs)}
            >
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        );
      })}
    </section>
  );
}
