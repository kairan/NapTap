"use client";

import { useState } from "react";
import type { MessageKey } from "./i18n.ts";
import { MAX_EVENT_TYPES, addEventType, removeEventType } from "./log.ts";
import { useDaybook } from "./store.tsx";
import type { EventColor, EventIcon } from "./types.ts";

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
 * The state and rules of defining a new event type: name, icon, colour, amount, timer, the limit and the
 * duplicate check, and the two writes. A failed write changes nothing and leaves the draft as it was.
 */
export function useEventTypeDraft() {
  const { store, commit } = useDaybook();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<EventIcon>("bottle");
  const [color, setColor] = useState<EventColor>("white");
  const [amount, setAmount] = useState(false);
  const [timed, setTimed] = useState(false);
  const trimmed = name.trim();
  const atLimit = store.eventTypes.length >= MAX_EVENT_TYPES;
  const duplicate =
    trimmed.length > 0 &&
    store.eventTypes.some(
      (type) => type.name.localeCompare(trimmed, undefined, { sensitivity: "accent" }) === 0,
    );

  /** Saves the draft. Only a saved draft is cleared. */
  function save(): boolean {
    if (!trimmed || duplicate || atLimit) return false;
    const saved = commit((state) => addEventType(state, { name: trimmed, icon, color, amount, timed }));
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
    save,
    remove,
  };
}
