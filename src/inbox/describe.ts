import { t, type MessageKey } from "../daybook/i18n.ts";
import { formatClock, formatDayStamp } from "@/daybook/domain/time.ts";
import type { Locale } from "@/daybook/domain/types.ts";
import { startOfDay } from "../lib/time.ts";
import type { Landed, Passed } from "./pull.ts";
import type { Outcome, OutcomeLabel } from "./record.ts";
import type { SkipReason } from "./apply.ts";

// Words for the toast and for Conta. Entries are named with the glossary's kinds (Sono,
// Amamentação, Fralda, Remédio, Saúde), a custom entry by its event type.

const KIND_KEYS = {
  sleep: "orb.sleep",
  breast: "orb.breast",
  diaper: "orb.diaper",
  medicine: "orb.medicine",
  health: "orb.health",
} as const;

export function skipReasonText(reason: SkipReason, locale: Locale): string {
  return t(locale, `assistant.reason.${reason}`);
}

function kindWord(label: OutcomeLabel, locale: Locale): string {
  if (label.kind === "custom") return label.name ?? t(locale, "eventType.add");
  const base = t(locale, KIND_KEYS[label.kind]);
  return label.name ? `${base} · ${label.name}` : base;
}

/** "Amamentação, 13:45–14:00", "Sono, 14:00–…" (running), "Fralda, 13:30" (a point). */
export function describeLabel(label: OutcomeLabel, locale: Locale): string {
  const start = formatClock(new Date(label.start));
  const when = !label.timer
    ? start
    : label.end
      ? `${start}–${formatClock(new Date(label.end))}`
      : `${start}–…`;
  return `${kindWord(label, locale)}, ${when}`;
}

/** `describeLabel`, with the day in front when it is not today. */
export function describeLabelOnDay(label: OutcomeLabel, locale: Locale, now: Date): string {
  const text = describeLabel(label, locale);
  const day = new Date(label.start);
  if (startOfDay(day).getTime() === startOfDay(now).getTime()) return text;
  return `${formatDayStamp(day, locale)} ${text}`;
}

const STATUS_KEYS: Record<Outcome["status"], MessageKey> = {
  applied: "assistant.outcome.applied",
  skipped: "assistant.outcome.skipped",
  discarded: "assistant.outcome.discarded",
  expired: "assistant.outcome.expired",
};

/** One row of the recent list on Conta: status, then what it was, then why it was left out. */
export function describeOutcome(outcome: Outcome, locale: Locale, now: Date): string {
  const parts: string[] = [t(locale, STATUS_KEYS[outcome.status])];
  if (outcome.label) parts.push(describeLabelOnDay(outcome.label, locale, now));
  if (outcome.status === "skipped" && outcome.reason) parts.push(skipReasonText(outcome.reason, locale));
  return parts.join(" · ");
}

const countText = (locale: Locale, n: number, one: MessageKey, other: MessageKey) =>
  t(locale, n === 1 ? one : other).replace("{n}", String(n));

/**
 * What the toast says after a pull that applied or skipped something. With anything applied it
 * names what landed and offers Desfazer; with nothing applied it says nothing was added and why.
 */
export function toastText(
  result: { applied: Landed[]; skipped: Passed[] },
  locale: Locale,
  labelOf: (entry: Landed["entry"]) => OutcomeLabel,
): { message: string; canUndo: boolean } {
  const { applied, skipped } = result;
  if (applied.length === 0) {
    const first = skipped[0] ? skipReasonText(skipped[0].reason, locale) : "";
    const message =
      skipped.length > 1
        ? t(locale, "assistant.toast.noneMore")
            .replace("{reason}", first)
            .replace("{n}", String(skipped.length - 1))
        : t(locale, "assistant.toast.none").replace("{reason}", first);
    return { message, canUndo: false };
  }
  const named =
    applied.length <= 2
      ? applied.map((item) => describeLabel(labelOf(item.entry), locale)).join(" · ")
      : t(locale, "assistant.toast.many").replace("{n}", String(applied.length));
  const message = skipped.length
    ? `${named} · ${countText(locale, skipped.length, "assistant.toast.notAdded.one", "assistant.toast.notAdded.other")}`
    : named;
  return { message, canUndo: true };
}
