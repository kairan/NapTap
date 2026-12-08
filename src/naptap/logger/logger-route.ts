import type { ReminderTarget } from "@/naptap/domain/reminders.ts";
import { targetKey } from "@/naptap/domain/reminders.ts";
import type { ActivityKind } from "@/naptap/domain/types.ts";

/** What a new entry's page logs: one of the activities, or an event type the parent made. */
export type NewEntryTarget = { kind: ActivityKind } | { kind: "custom"; typeId: string };

/**
 * Which logger page is open. An edit names only the entry: its kind is read from the log, so a
 * route cannot pair one kind with another kind's entry.
 */
export type LoggerRoute =
  | { mode: "new"; what: NewEntryTarget }
  | { mode: "edit"; entryId: string }
  | { mode: "new-type" }
  | { mode: "reminders"; target?: ReminderTarget };

/** The running entry's page when there is one (a panel's Mais detalhes), otherwise a new one. */
export function newOrEdit(what: NewEntryTarget, entryId: string | null = null): LoggerRoute {
  return entryId === null ? { mode: "new", what } : { mode: "edit", entryId };
}

/** One key per page, so opening another page starts its form over. */
export function routeKey(route: LoggerRoute): string {
  switch (route.mode) {
    case "new-type":
      return "new-type";
    case "reminders":
      return route.target ? `reminders-${targetKey(route.target)}` : "reminders";
    case "edit":
      return `edit-${route.entryId}`;
    case "new":
      return route.what.kind === "custom" ? `new-custom-${route.what.typeId}` : `new-${route.what.kind}`;
  }
}
