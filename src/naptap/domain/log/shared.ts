import type { MessageKey } from "@/naptap/i18n.ts";
import { NOTE_MAX_LENGTH } from "../note-counter.ts";

/** The longest medicine name or health title the log holds. */
export const NAME_MAX_LENGTH = 80;

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // An id, not a time: only a browser with no crypto.randomUUID reaches it.
  // eslint-disable-next-line no-restricted-syntax -- the clock as entropy for an id, never stored as a time
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Text as the log holds it: nothing around it to trim, and at most `max` characters. Trimming is
 * the form's draft parser's; a change refuses text it would have to change, never cuts or trims it.
 */
export function isStoredText(value: string, max: number): boolean {
  return value === value.trim() && value.length <= max;
}

export function isStoredNote(note: string): boolean {
  return isStoredText(note, NOTE_MAX_LENGTH);
}

/** A medicine name or a health title: stored text that is not empty. */
export function isStoredName(value: string): boolean {
  return value !== "" && isStoredText(value, NAME_MAX_LENGTH);
}

/**
 * Why an instant cannot be stored as given, or null. A time ahead of this clock is refused, not
 * moved to now: what the parent typed is stored as typed, or not at all.
 */
export function instantProblem(at: string, now: Date): MessageKey | null {
  const ms = Date.parse(at);
  if (Number.isNaN(ms)) return "log.invalid";
  return ms > now.getTime() ? "form.timeFuture" : null;
}

/**
 * The same for an edited instant. A time the form left as stored stays exactly as stored, even
 * when it is ahead of this clock (the assistant inbox allows a few minutes of skew, and another
 * device's clock may run ahead): saving a note is not a request to move it.
 */
export function editedInstantProblem(stored: string, at: string, now: Date): MessageKey | null {
  return at === stored ? null : instantProblem(at, now);
}

/** Why a span typed in after the fact cannot be stored, or null. */
export function typedSpanProblem(startedAt: string, endedAt: string, now: Date): MessageKey | null {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return "log.invalid";
  if (startMs > now.getTime() || endMs > now.getTime()) return "form.timeFuture";
  return endMs < startMs ? "form.endBeforeStart" : null;
}

export function isValidStart(
  startedAt: string,
  now: Date,
  endedAt: string | null,
): boolean {
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs) || startMs > now.getTime()) return false;
  if (endedAt !== null && startMs > Date.parse(endedAt)) return false;
  return true;
}

export function isValidEnd(endedAt: string, startedAt: string, now: Date): boolean {
  const endMs = Date.parse(endedAt);
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(endMs) || Number.isNaN(startMs)) return false;
  if (endMs > now.getTime()) return false;
  if (endMs < startMs) return false;
  return true;
}

/**
 * Why a timer's new start and end cannot be stored, or null. The form says it while the parent
 * types (time-rules.ts), and the change refuses with it: one rule, and nothing is kept from the
 * stored times behind the parent's back. An unchanged time is never refused.
 */
export function intervalProblem(
  entry: { startedAt: string; endedAt: string | null },
  startedAt: string,
  endedAt: string | undefined,
  now: number,
): MessageKey | null {
  if (Number.isNaN(Date.parse(startedAt))) return "log.invalid";
  if (startedAt !== entry.startedAt && Date.parse(startedAt) > now) return "form.timeFuture";
  if (endedAt !== undefined) {
    if (Number.isNaN(Date.parse(endedAt))) return "log.invalid";
    if (endedAt !== entry.endedAt && Date.parse(endedAt) > now) return "form.timeFuture";
    if (Date.parse(endedAt) < Date.parse(startedAt)) return "form.endBeforeStart";
  }
  return null;
}
