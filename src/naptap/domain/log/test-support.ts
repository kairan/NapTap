// For tests: each change in domain/log, answering the log after it (the same log when it was
// refused or had nothing to do). A test that cares which of those it was calls the change itself
// and reads `kind`.
import { stateAfter, type Change } from "../change.ts";
import type { LogState } from "../types.ts";
import * as baby from "./baby.ts";
import * as breast from "./breast.ts";
import * as custom from "./custom.ts";
import * as entries from "./entries.ts";
import * as eventTypes from "./event-types.ts";
import * as instant from "./instant.ts";
import * as routine from "./routine.ts";
import * as settings from "./settings.ts";
import * as sleep from "./sleep.ts";

function after<A extends unknown[]>(change: (state: LogState, ...args: A) => Change<string>) {
  return (state: LogState, ...args: A): LogState => stateAfter(state, change(state, ...args));
}

export const saveBaby = after(baby.saveBaby);
export const continueSide = after(breast.continueSide);
export const startNewFeed = after(breast.startNewFeed);
export const startSide = after(breast.startSide);
export const pauseBreast = after(breast.pauseBreast);
export const stopBreast = after(breast.stopBreast);
export const saveFeed = after(breast.saveFeed);
export const rewriteBreast = after(breast.rewriteBreast);
export const createCompletedBreast = after(breast.createCompletedBreast);
export const createCustomEntry = after(custom.createCustomEntry);
export const createCompletedCustomTimer = after(custom.createCompletedCustomTimer);
export const startCustomTimer = after(custom.startCustomTimer);
export const stopCustomTimer = after(custom.stopCustomTimer);
export const resumeCustomTimer = after(custom.resumeCustomTimer);
export const saveCustomTimer = after(custom.saveCustomTimer);
export const updateCustomEntry = after(custom.updateCustomEntry);
export const deleteEntry = after(entries.deleteEntry);
export const addEventType = after(eventTypes.addEventType);
export const updateEventType = after(eventTypes.updateEventType);
export const removeEventType = after(eventTypes.removeEventType);
export const createInstant = after(instant.createInstant);
export const updateInstant = after(instant.updateInstant);
export const saveRoutineAge = after(routine.saveRoutineAge);
export const applyRoutineEdits = after(routine.applyRoutineEdits);
export const setLocale = after(settings.setLocale);
export const setSkyTheme = after(settings.setSkyTheme);
export const startSleep = after(sleep.startSleep);
export const createCompletedSleep = after(sleep.createCompletedSleep);
export const stopSleep = after(sleep.stopSleep);
export const resumeSleep = after(sleep.resumeSleep);
export const saveSleep = after(sleep.saveSleep);

/** The sleep's or the feed's save, by the entry's kind, as the two edit pages call them. */
export function saveTimed(
  state: LogState,
  id: string,
  input: { note: string; startedAt: string; endedAt?: string; pauseMs?: number; sleepKind?: sleep.SleepDraft["sleepKind"] },
  now: Date,
): LogState {
  const entry = state.entries.find((item) => item.id === id);
  if (entry?.kind === "sleep") return saveSleep(state, id, { ...input, pauseMs: input.pauseMs ?? entry.pausedMs ?? 0 }, now);
  return saveFeed(state, id, input, now);
}
