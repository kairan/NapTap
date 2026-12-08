import {
  ACTIVITY_KINDS,
  dueReminderAt,
  reminderFor,
  targetKey,
  targetName,
  type Reminder,
  type ReminderTarget,
} from "@/naptap/domain/reminders.ts";
import { formatAgo, formatSummaryDuration } from "@/naptap/domain/time.ts";
import type { EventType, Locale, LogEntry } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import { isDismissed } from "@/reminders/dismissed.ts";
import type { Reminders, ReminderStatus, SyncProblem } from "@/reminders/use-reminders.ts";

export type ReminderRowItem = {
  key: string;
  target: ReminderTarget;
  name: string;
  custom: EventType | null;
  summary: string;
  hasReminder: boolean;
};

export type ReminderCardAction = {
  kind: "on" | "off";
  label: string;
  primary: boolean;
  disabled: boolean;
};

export type ReminderCardProblem = {
  text: string;
  retry?: () => void;
};

export type ReminderCardView = {
  description: string;
  action: ReminderCardAction | null;
  problem: ReminderCardProblem | null;
};

/** One summary line for a single type's reminder: "Depois de 3h · 08:00, 20:00", or "Sem lembretes". */
export function reminderSummary(reminder: Reminder | undefined, locale: Locale): string {
  if (!reminder) return t(locale, "reminder.none");
  const parts: string[] = [];
  if (reminder.afterMs !== undefined) {
    parts.push(
      fill(t(locale, "reminder.summaryAfter"), {
        duration: formatSummaryDuration(reminder.afterMs),
      }),
    );
  }
  if (reminder.times.length > 0) parts.push(reminder.times.join(", "));
  return parts.length > 0 ? parts.join(" · ") : t(locale, "reminder.none");
}

export type OrbReminderState = "armed" | "due";

export type DueReminderItem = {
  key: string;
  target: ReminderTarget;
  name: string;
  custom: EventType | null;
  dueAtMs: number;
  ago: string;
};

const EMPTY_DISMISSED: ReadonlyMap<string, number> = new Map();

/**
 * Which activity and custom-type keys have an active reminder on this phone, and whether each has
 * already come due without a newer entry. Dismissing the card on Hoje does not reset the orb bell:
 * only a newer entry (or running timer) of that type clears it. Empty while notifications are off.
 */
export function orbReminderStates(
  reminders: readonly Reminder[],
  entries: readonly LogEntry[],
  now: Date,
  notificationsOn: boolean,
): Map<string, OrbReminderState> {
  if (!notificationsOn) return new Map();
  return new Map(
    reminders.map((reminder) => [
      targetKey(reminder.target),
      dueReminderAt(reminder, entries, now) !== null ? "due" : "armed",
    ]),
  );
}

/**
 * The reminders that have already passed on this phone and have not been dismissed or followed by a
 * newer entry, oldest overdue first, for Hoje's Lembretes card above the history list.
 */
export function dueReminderItems(
  reminders: readonly Reminder[],
  entries: readonly LogEntry[],
  eventTypes: readonly EventType[],
  now: Date,
  locale: Locale,
  notificationsOn: boolean,
  dismissed: ReadonlyMap<string, number> = EMPTY_DISMISSED,
): DueReminderItem[] {
  if (!notificationsOn) return [];
  const items: DueReminderItem[] = [];
  const nowMs = now.getTime();
  for (const reminder of reminders) {
    const dueAtMs = dueReminderAt(reminder, entries, now);
    if (dueAtMs === null) continue;
    const key = targetKey(reminder.target);
    if (isDismissed(dismissed, key, dueAtMs)) continue;
    const { target } = reminder;
    const custom =
      target.kind === "custom" ? (eventTypes.find((type) => type.id === target.typeId) ?? null) : null;
    const name = custom ? custom.name : targetName(target, eventTypes, locale);
    if (name === null) continue;
    items.push({
      key,
      target: reminder.target,
      name,
      custom,
      dueAtMs,
      ago: formatAgo(nowMs - dueAtMs, locale),
    });
  }
  items.sort((a, b) => a.dueAtMs - b.dueAtMs || a.key.localeCompare(b.key));
  return items;
}

/** The built-in activities first, then custom event types, each with its reminder summary. */
export function reminderRowItems(
  reminders: readonly Reminder[],
  eventTypes: readonly EventType[],
  locale: Locale,
): ReminderRowItem[] {
  const builtIns: ReminderRowItem[] = ACTIVITY_KINDS.map((kind) => {
    const target: ReminderTarget = { kind };
    const found = reminderFor(reminders, target);
    return {
      key: targetKey(target),
      target,
      name: targetName(target, eventTypes, locale) ?? kind,
      custom: null,
      summary: reminderSummary(found, locale),
      hasReminder: found !== undefined,
    };
  });
  const custom: ReminderRowItem[] = eventTypes.map((type) => {
    const target: ReminderTarget = { kind: "custom", typeId: type.id };
    const found = reminderFor(reminders, target);
    return {
      key: targetKey(target),
      target,
      name: type.name,
      custom: type,
      summary: reminderSummary(found, locale),
      hasReminder: found !== undefined,
    };
  });
  return [...builtIns, ...custom];
}

/** The quiet status line under "Lembretes" on Conta. */
export function accountReminderSummary(status: ReminderStatus, reminderCount: number, locale: Locale): string {
  switch (status) {
    case "checking":
      return t(locale, "reminder.checking");
    case "on":
      if (reminderCount === 0) return t(locale, "reminder.statusOn");
      return fill(
        t(locale, reminderCount === 1 ? "reminder.statusOnCount.one" : "reminder.statusOnCount.other"),
        { n: String(reminderCount) },
      );
    case "off":
      return t(locale, "reminder.statusOff");
    case "denied":
      return t(locale, "reminder.statusBlocked");
    case "needs-install":
      return t(locale, "reminder.statusNeedsInstall");
    case "unavailable":
      return t(locale, "reminder.statusUnavailable");
    case "unsupported":
      return t(locale, "reminder.statusUnsupported");
  }
}

function syncProblem(error: SyncProblem, retry: () => void, locale: Locale): ReminderCardProblem {
  switch (error) {
    case "failed":
    case "unavailable":
      return { text: t(locale, "reminder.syncFailed"), retry };
    case "full":
      return { text: t(locale, "reminder.syncFull") };
    case "busy":
      return { text: t(locale, "reminder.syncBusy") };
  }
}

function cardProblem(
  reminders: Pick<Reminders, "status" | "failed" | "sync">,
  locale: Locale,
): ReminderCardProblem | null {
  if (reminders.failed) {
    return {
      text: t(locale, reminders.status === "on" ? "reminder.turnOffFailed" : "reminder.turnOnFailed"),
    };
  }
  if (reminders.status !== "on") return null;
  switch (reminders.sync.kind) {
    case "idle":
    case "loading":
    case "ok":
      return null;
    case "error":
      return syncProblem(reminders.sync.error, reminders.sync.retry, locale);
  }
}

/** What the status card at the top of Lembretes shows for every permission and upload state. */
export function reminderCardView(
  reminders: Pick<Reminders, "status" | "busy" | "failed" | "sync">,
  reminderCount: number,
  locale: Locale,
): ReminderCardView {
  const problem = cardProblem(reminders, locale);
  switch (reminders.status) {
    case "checking":
      return {
        description: t(locale, "reminder.checking"),
        action: { kind: "on", label: t(locale, "reminder.turnOn"), primary: false, disabled: true },
        problem: null,
      };
    case "off":
      return {
        description: t(locale, reminderCount > 0 ? "reminder.stateOffWithRules" : "reminder.stateOff"),
        action: { kind: "on", label: t(locale, "reminder.turnOn"), primary: true, disabled: reminders.busy },
        problem,
      };
    case "on":
      return {
        description: t(locale, reminderCount === 0 ? "reminder.stateOnEmpty" : "reminder.stateOn"),
        action: { kind: "off", label: t(locale, "reminder.turnOff"), primary: false, disabled: reminders.busy },
        problem,
      };
    case "denied":
      return { description: t(locale, "reminder.stateDenied"), action: null, problem };
    case "needs-install":
      return { description: t(locale, "reminder.stateNeedsInstall"), action: null, problem };
    case "unsupported":
      return { description: t(locale, "reminder.stateUnsupported"), action: null, problem };
    case "unavailable":
      return { description: t(locale, "reminder.stateUnavailable"), action: null, problem };
  }
}
