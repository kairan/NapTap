"use client";

import { useState } from "react";
import type { MessageKey } from "./i18n.ts";
import {
  MAX_EVENT_TYPES,
  addEventType,
  eventTypeUpdateCost,
  hasRunningTimer,
  removeEventType,
  updateEventType,
} from "./log.ts";
import { useDaybook } from "./store.tsx";
import type { EventColor, EventIcon, EventType } from "./types.ts";

export const ICON_LABEL: Record<EventIcon, MessageKey> = {
  bottle: "eventType.icon.bottle",
  bath: "eventType.icon.bath",
  baby: "eventType.icon.baby",
  solids: "eventType.icon.solids",
  star: "eventType.icon.star",
  spark: "eventType.icon.spark",
  weight: "eventType.icon.weight",
  height: "eventType.icon.height",
  vaccine: "eventType.icon.vaccine",
  doctor: "eventType.icon.doctor",
  walk: "eventType.icon.walk",
  sun: "eventType.icon.sun",
  play: "eventType.icon.play",
  book: "eventType.icon.book",
  nails: "eventType.icon.nails",
  car: "eventType.icon.car",
  clothes: "eventType.icon.clothes",
  toy: "eventType.icon.toy",
  apple: "eventType.icon.apple",
  carrot: "eventType.icon.carrot",
  water: "eventType.icon.water",
  cake: "eventType.icon.cake",
  music: "eventType.icon.music",
  camera: "eventType.icon.camera",
  park: "eventType.icon.park",
  swim: "eventType.icon.swim",
  trophy: "eventType.icon.trophy",
  art: "eventType.icon.art",
  smile: "eventType.icon.smile",
  cry: "eventType.icon.cry",
  bandage: "eventType.icon.bandage",
  hospital: "eventType.icon.hospital",
  house: "eventType.icon.house",
  visit: "eventType.icon.visit",
  plane: "eventType.icon.plane",
  toothbrush: "eventType.icon.toothbrush",
};

/**
 * The state and rules of defining a new event type, or of changing one already defined (`editing`):
 * name, icon, colour, amount, timer, the limit and the duplicate check, and the writes. A failed
 * write changes nothing and leaves the draft as it was.
 */
export function useEventTypeDraft(editing: EventType | null = null) {
  const { store, commit } = useDaybook();
  const [name, setName] = useState(editing?.name ?? "");
  const [icon, setIcon] = useState<EventIcon>(editing?.icon ?? "bottle");
  const [color, setColor] = useState<EventColor>(editing?.color ?? "white");
  const [amount, setAmount] = useState(editing?.amount === true);
  const [timed, setTimed] = useState(editing?.timed ?? false);
  const trimmed = name.trim();
  const atLimit = !editing && store.eventTypes.length >= MAX_EVENT_TYPES;
  const duplicate =
    trimmed.length > 0 &&
    store.eventTypes.some(
      (type) =>
        type.id !== editing?.id &&
        type.name.localeCompare(trimmed, undefined, { sensitivity: "accent" }) === 0,
    );
  const input = { name: trimmed, icon, color, amount, timed };
  // Against what is stored now, so a change another tab made counts too.
  const stored = editing ? store.eventTypes.find((type) => type.id === editing.id) ?? null : null;
  const changed = editing
    ? !stored ||
      trimmed !== stored.name ||
      icon !== stored.icon ||
      color !== (stored.color ?? "white") ||
      amount !== (stored.amount === true) ||
      timed !== stored.timed
    : trimmed.length > 0;
  /** Turning the timer off while one of this type runs: refused until it is stopped. */
  const timerRunning = Boolean(stored?.timed && !timed && hasRunningTimer(store, stored.id));
  /** Entries a save would rewrite (a timer turned on or off, amounts dropped). */
  const cost = editing ? eventTypeUpdateCost(store, editing.id, input) : 0;

  /** Saves the draft. Only a saved new draft is cleared; an edit with no change saves trivially. */
  function save(): boolean {
    if (!trimmed || duplicate || atLimit) return false;
    if (editing) {
      if (!changed) return true;
      return commit((state) => updateEventType(state, editing.id, input));
    }
    const saved = commit((state) => addEventType(state, input));
    if (saved) setName("");
    return saved;
  }

  function remove(id: string): boolean {
    return commit((state) => removeEventType(state, id));
  }

  return {
    name,
    setName,
    icon,
    setIcon,
    color,
    setColor,
    amount,
    setAmount,
    timed,
    setTimed,
    trimmed,
    atLimit,
    duplicate,
    changed,
    timerRunning,
    cost,
    save,
    remove,
  };
}
