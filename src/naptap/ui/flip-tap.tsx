"use client";

import { createContext, useContext, useRef, type ReactNode } from "react";

// A control that flips in place (Dormir agora becomes Acordou, Retomar D becomes Retomar E, Parar becomes
// Retomar, Iniciar becomes Parar) puts its next action under the finger, so a quick double tap
// lands on the flipped control and undoes the first tap: a sleep that starts and stops, a feed that
// switches side and back. A tap on a control that differs from the previous tap on that control,
// inside this window, is that bounce and is ignored. The same tap twice goes through: the log
// already ignores starting what is running.
export const FLIP_TAP_WINDOW_MS = 600;

/**
 * Called with the control tapped (the circle, the button's slot) and the tap it would make there
 * (`stop`, `start-side-left`); answers whether the tap goes through, and records it for the next.
 */
export type FlipTapGuard = (control: string, tap: string) => boolean;

function useOwnGuard(): FlipTapGuard {
  const last = useRef<{ control: string; tap: string; at: number } | null>(null);
  return (control, tap) => {
    const at = Date.now();
    const previous = last.current;
    if (
      previous &&
      previous.control === control &&
      previous.tap !== tap &&
      at - previous.at >= 0 &&
      at - previous.at < FLIP_TAP_WINDOW_MS
    ) {
      return false;
    }
    last.current = { control, tap, at };
    return true;
  };
}

const FlipTapContext = createContext<FlipTapGuard | null>(null);

/**
 * One guard for everything under it. The flipped control is often a new component: a form starts
 * over when its timer stops, and Iniciar hands over to the edit page, so the guard lives above them.
 */
export function FlipTapScope({ children }: { children: ReactNode }) {
  const guard = useOwnGuard();
  return <FlipTapContext.Provider value={guard}>{children}</FlipTapContext.Provider>;
}

/** The nearest scope's guard; a component drawn outside one (on /design) keeps its own. */
export function useFlipTap(): FlipTapGuard {
  const own = useOwnGuard();
  return useContext(FlipTapContext) ?? own;
}
