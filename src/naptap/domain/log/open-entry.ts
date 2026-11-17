import { isRunning, type TimerCustomEntry } from "../entry-span.ts";
import type { BreastEntry, LogEntry, SleepEntry } from "../types.ts";

/** Which timer: sleeps compete with sleeps, feeds with feeds, a custom type with itself. */
export type OpenKey = "sleep" | "breast" | { typeId: string };

/**
 * The running timer of one kind. Only one runs at a time; when a hand-edited or merged log holds
 * more, the latest start is the one. A start ahead of the clock counts (the inbox lands entries up
 * to five minutes ahead): Hoje, the forms and the changes all see the same open entry, so a sleep
 * that starts in two minutes reads as asleep and offers Acordou, instead of reading as awake while
 * Dormir agora refuses to start a second one.
 */
export function openEntry(entries: readonly LogEntry[], key: "sleep"): SleepEntry | null;
export function openEntry(entries: readonly LogEntry[], key: "breast"): BreastEntry | null;
export function openEntry(entries: readonly LogEntry[], key: { typeId: string }): TimerCustomEntry | null;
export function openEntry(entries: readonly LogEntry[], key: OpenKey): LogEntry | null {
  let chosen: LogEntry | null = null;
  let chosenStartMs = -Infinity;
  for (const entry of entries) {
    if (!isRunning(entry) || !matches(entry, key)) continue;
    const startedMs = Date.parse(entry.startedAt);
    if (chosen === null || startedMs > chosenStartMs) {
      chosen = entry;
      chosenStartMs = startedMs;
    }
  }
  return chosen;
}

function matches(entry: LogEntry, key: OpenKey): boolean {
  if (typeof key === "string") return entry.kind === key;
  return entry.kind === "custom" && entry.typeId === key.typeId;
}
