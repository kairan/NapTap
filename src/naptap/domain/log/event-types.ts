import type { CustomEntry, EventColor, EventIcon, EventType, LogState } from "../types.ts";
import { isEventColor, isEventIcon } from "../types.ts";
import { runningTimer } from "./custom.ts";
import { newId } from "./shared.ts";

export const MAX_EVENT_TYPES = 12;
export const EVENT_TYPE_NAME_MAX = 40;

function eventTypeName(value: string): string {
  return value.trim().slice(0, EVENT_TYPE_NAME_MAX);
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
): LogState {
  const name = eventTypeName(input.name);
  if (!name || !isEventIcon(input.icon)) return state;
  if (input.color !== undefined && !isEventColor(input.color)) return state;
  const color = input.color && input.color !== "white" ? input.color : null;
  if (state.eventTypes.length >= MAX_EVENT_TYPES) return state;
  if (state.eventTypes.some((type) => sameEventTypeName(type.name, name))) return state;
  return {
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
  };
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
export function updateEventType(state: LogState, id: string, input: EventTypeInput): LogState {
  const type = state.eventTypes.find((item) => item.id === id);
  if (!type) return state;
  const name = eventTypeName(input.name);
  if (!name || !isEventIcon(input.icon)) return state;
  if (input.color !== undefined && !isEventColor(input.color)) return state;
  if (state.eventTypes.some((other) => other.id !== id && sameEventTypeName(other.name, name))) {
    return state;
  }
  const timed = input.timed === true;
  if (type.timed && !timed && runningTimer(state, id) !== null) return state;
  const color = input.color && input.color !== "white" ? input.color : null;
  const next: EventType = {
    id,
    name,
    icon: input.icon,
    ...(color ? { color } : {}),
    ...(input.amount === true ? { amount: true as const } : {}),
    timed,
  };
  if (sameEventType(next, type)) return state;
  const entries = next.amount
    ? state.entries
    : state.entries.map((entry) => {
        if (entry.kind !== "custom" || entry.typeId !== id || !entry.amount) return entry;
        const kept: CustomEntry = { ...entry };
        delete kept.amount;
        return kept;
      });
  return {
    ...state,
    eventTypes: state.eventTypes.map((item) => (item.id === id ? next : item)),
    entries,
  };
}

export function removeEventType(state: LogState, id: string): LogState {
  if (!state.eventTypes.some((type) => type.id === id)) return state;
  return {
    ...state,
    eventTypes: state.eventTypes.filter((type) => type.id !== id),
    entries: state.entries.filter((entry) => entry.kind !== "custom" || entry.typeId !== id),
  };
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
