"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useReminders, type Reminders } from "./use-reminders.ts";

const RemindersContext = createContext<Reminders | null>(null);

/**
 * Runs reminders for the whole app, not only while their screen is open: the server's list
 * follows the log wherever the parent is. Wrap the app once, inside LogProvider.
 */
export function RemindersProvider({ children }: { children: ReactNode }) {
  const reminders = useReminders();
  return <RemindersContext.Provider value={reminders}>{children}</RemindersContext.Provider>;
}

/** The reminders state, or null outside RemindersProvider. */
export function useRemindersState(): Reminders | null {
  return useContext(RemindersContext);
}

/** Supplies a fixed Reminders state for tests and the /design board. */
export function RemindersTestProvider({ value, children }: { value: Reminders; children: ReactNode }) {
  return <RemindersContext.Provider value={value}>{children}</RemindersContext.Provider>;
}
