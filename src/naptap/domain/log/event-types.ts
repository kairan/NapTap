import { changed, refused, unchanged, type Change } from "../change.ts";
import type { CustomEntry, EventColor, EventIcon, EventType, LogState } from "../types.ts";
import { isEventColor, isEventIcon } from "../types.ts";
import { runningTimer } from "./custom.ts";
import { isStoredText, newId } from "./shared.ts";

export const MAX_EVENT_TYPES = 12;
export const EVENT_TYPE_NAME_MAX = 40;

/** A name as the type form gives it (trimmed, useEventTypeDraft): not empty, and short enough. */
function isEventTypeName(value: string): boolean {
  return value !== "" && isStoredText(value, EVENT_TYPE_NAME_MAX);
}

function sameEventTypeName(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) === 0;
}

export type EventTypeInput = {
  name: string;
  icon: EventIcon;
  color?: EventColor;
  amount?: boolean;
  timed?: boolean;
};

export function addEventType(
  state: LogState,
  input: { name: string; icon: EventIcon; color?: EventColor; amount?: boolean; timed?: boolean },
): Change {
  const { name } = input;
  if (!isEventTypeName(name) || !isEventIcon(input.icon)) return refused("log.invalid");
  if (input.color !== undefined && !isEventColor(input.color)) return refused("log.invalid");
  const color = input.color && input.color !== "white" ? input.color : null;
  if (state.eventTypes.length >= MAX_EVENT_TYPES) return refused("eventType.limit");
  if (state.eventTypes.some((type) => sameEventTypeName(type.name, name))) return refused("eventType.duplicate");
  return changed({
    ...state,
    eventTypes: [
      ...state.eventTypes,
      {
        id: newId(),
        name,
        icon: input.icon,
        ...(color ? { color } : {}),
        ...(input.amount === true ? { amount: true as const } : {}),
        timed: input.timed === true,
      },
    ],
  });
}

/** How many logged entries of this type would lose their amount: Montante turned off. */
export function eventTypeUpdateCost(state: LogState, id: string, input: EventTypeInput): number {
  const type = state.eventTypes.find((item) => item.id === id);
  if (!type || type.amount !== true || input.amount === true) return 0;
  return state.entries.filter((entry) => entry.kind === "custom" && entry.typeId === id && entry.amount)
    .length;
}

/**
 * Changes a type's name, icon, colour, amount and timer. The timer only decides how new entries
 * are logged: each logged entry keeps its shape (an instant stays a point, a timer keeps its start
 * and end), so turning it off and on loses nothing. Amounts go when the type stops taking them.
 * A type with a timer still running keeps its timer: that change is refused.
 */
export function updateEventType(state: LogState, id: string, input: EventTypeInput): Change {
  const type = state.eventTypes.find((item) => item.id === id);
  if (!type) return refused("log.typeGone");
  const { name } = input;
  if (!isEventTypeName(name) || !isEventIcon(input.icon)) return refused("log.invalid");
  if (input.color !== undefined && !isEventColor(input.color)) return refused("log.invalid");
  if (state.eventTypes.some((other) => other.id !== id && sameEventTypeName(other.name, name))) {
    return refused("eventType.duplicate");
  }
  const timed = input.timed === true;
  if (type.timed && !timed && runningTimer(state, id) !== null) return refused("eventType.timerRunning");
  const color = input.color && input.color !== "white" ? input.color : null;
  const next: EventType = {
    id,
    name,
    icon: input.icon,
    ...(color ? { color } : {}),
    ...(input.amount === true ? { amount: true as const } : {}),
    timed,
  };
  if (sameEventType(next, type)) return unchanged;
  const entries = next.amount
    ? state.entries
    : state.entries.map((entry) => {
        if (entry.kind !== "custom" || entry.typeId !== id || !entry.amount) return entry;
        const kept: CustomEntry = { ...entry };
        delete kept.amount;
        return kept;
      });
  return changed({
    ...state,
    eventTypes: state.eventTypes.map((item) => (item.id === id ? next : item)),
    entries,
  });
}

/** Removing a type that is already gone (in another tab) is nothing to do. */
export function removeEventType(state: LogState, id: string): Change {
  if (!state.eventTypes.some((type) => type.id === id)) return unchanged;
  return changed({
    ...state,
    eventTypes: state.eventTypes.filter((type) => type.id !== id),
    reminders: state.reminders.filter((reminder) => reminder.target.kind !== "custom" || reminder.target.typeId !== id),
    entries: state.entries.filter((entry) => entry.kind !== "custom" || entry.typeId !== id),
  });
}

function sameEventType(a: EventType, b: EventType): boolean {
  return (
    a.name === b.name &&
    a.icon === b.icon &&
    (a.color ?? null) === (b.color ?? null) &&
    (a.amount === true) === (b.amount === true) &&
    a.timed === b.timed
  );
}
