"use client";

import { useState } from "react";
import type { MessageKey } from "@/naptap/i18n.ts";
import { runningTimer } from "@/naptap/domain/log/custom.ts";
import { MAX_EVENT_TYPES, addEventType, eventTypeUpdateCost, removeEventType, updateEventType, type EventTypeInput } from "@/naptap/domain/log/event-types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import type { EventColor, EventIcon, EventType } from "@/naptap/domain/types.ts";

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
  const { store, commit } = useLog();
  const [name, setName] = useState(editing?.name ?? "");
  const [icon, setIcon] = useState<EventIcon>(editing?.icon ?? "bottle");
  const [color, setColor] = useState<EventColor>(editing?.color ?? "white");
  const [amount, setAmount] = useState(editing?.amount === true);
  const [timed, setTimed] = useState(editing?.timed ?? false);
  // The type as it was when the form opened. A field differs from it only when the parent changed
  // it here; the others follow what is stored, so another tab's change is not written back.
  const [original] = useState(editing);
  const trimmed = name.trim();
  const atLimit = !editing && store.eventTypes.length >= MAX_EVENT_TYPES;
  const edited = original
    ? {
        name: trimmed !== original.name,
        icon: icon !== original.icon,
        color: color !== (original.color ?? "white"),
        amount: amount !== (original.amount === true),
        timed: timed !== original.timed,
      }
    : null;
  /** This form's changes over a type as stored: the fields it did not touch keep their value. */
  function over(current: EventType): EventTypeInput {
    return {
      name: edited?.name ? trimmed : current.name,
      icon: edited?.icon ? icon : current.icon,
      color: edited?.color ? color : current.color ?? "white",
      amount: edited?.amount ? amount : current.amount === true,
      timed: edited?.timed ? timed : current.timed,
    };
  }
  const stored = editing ? store.eventTypes.find((type) => type.id === editing.id) ?? null : null;
  const input: EventTypeInput = stored
    ? over(stored)
    : { name: trimmed, icon, color, amount, timed };
  const duplicate =
    input.name.length > 0 &&
    store.eventTypes.some(
      (type) =>
        type.id !== editing?.id &&
        type.name.localeCompare(input.name, undefined, { sensitivity: "accent" }) === 0,
    );
  const changed = edited ? Object.values(edited).some(Boolean) : trimmed.length > 0;
  /** Turning the timer off while one of this type runs: refused until it is stopped. */
  const timerRunning = Boolean(stored?.timed && !input.timed && runningTimer(store, stored.id) !== null);
  /** Entries a save would take the amount from (Montante turned off). */
  const cost = stored ? eventTypeUpdateCost(store, stored.id, input) : 0;

  /** Saves the draft. Only a saved new draft is cleared; an edit with nothing to change saves trivially. */
  function save(): boolean {
    if (!input.name || duplicate || atLimit) return false;
    if (editing) {
      if (!changed || !stored) return true;
      // Refused while a timer of the type runs, whichever button asked.
      if (timerRunning) return false;
      // Already as stored (another tab made the same change): nothing to write. Compared field by
      // field, because updateEventType also hands back the same state when it refuses.
      if (
        input.name === stored.name &&
        input.icon === stored.icon &&
        input.color === (stored.color ?? "white") &&
        input.amount === (stored.amount === true) &&
        input.timed === stored.timed
      ) {
        return true;
      }
      // Over the type as stored at write time, not as this render saw it.
      return commit((state) => {
        const current = state.eventTypes.find((type) => type.id === editing.id);
        return current ? updateEventType(state, editing.id, over(current)) : state;
      });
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
