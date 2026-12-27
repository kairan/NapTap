"use client";

import { BellRing, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { ReminderTarget } from "@/naptap/domain/reminders.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import type { DueReminderItem } from "@/naptap/reminders/reminder-view.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";

type PendingFocus = {
  neighborKey: string | null;
  fallback: HTMLElement | null;
};

/**
 * The Lembretes card on Hoje, under the circles, above Plano de hoje and the log: shows reminders whose time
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
  const titleId = useId();
  const flipTap = useFlipTap();
  const sectionRef = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<PendingFocus | null>(null);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const section = sectionRef.current;
    if (section) {
      const target =
        (pending.neighborKey
          ? [...section.querySelectorAll<HTMLElement>('[data-action="dismiss-reminder"]')].find(
              (el) => el.dataset.dismissTarget === pending.neighborKey,
            )
          : null) ?? section.querySelector<HTMLElement>('[data-action="dismiss-reminder"]');
      if (target) {
        target.focus();
        return;
      }
    }
    if (pending.fallback && pending.fallback.isConnected) {
      pending.fallback.focus();
    }
  }, [items]);

  if (items.length === 0) return null;

  function dismissRow(item: DueReminderItem, index: number) {
    // The row below shifts straight up into this slot (and receives focus), so guard against a
    // bounced double tap or repeated key press accidentally dismissing two due reminders.
    if (!flipTap("due-dismiss", item.key)) return;
    const neighborKey = items[index + 1]?.key ?? items[index - 1]?.key ?? null;
    const section = sectionRef.current;
    const fallback =
      section?.nextElementSibling?.querySelector<HTMLElement>("button, [href], [tabindex]") ??
      section?.closest<HTMLElement>(".naptap-home")?.querySelector<HTMLElement>('[data-testid="naptap-reminders-open"]') ??
      null;
    pendingFocus.current = { neighborKey, fallback };
    onDismiss(item.key, item.dueAtMs);
  }

  return (
    <section
      ref={sectionRef}
      className="naptap-glass naptap-list naptap-due-list"
      aria-labelledby={titleId}
      data-testid="naptap-due-reminders"
    >
      <h2 id={titleId} className="naptap-due-title">
        {t(locale, "reminder.title")}
      </h2>
      {items.map((item, index) => {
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
              data-dismiss-target={item.key}
              aria-label={fill(t(locale, "reminder.dismiss"), { name: item.name })}
              onClick={() => dismissRow(item, index)}
            >
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        );
      })}
    </section>
  );
}
