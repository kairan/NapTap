import { useRef } from "react";
import type { QuickAction } from "@/daybook/domain/quick-log.ts";

// A timer control flips in place (Dormir agora becomes Acordou, D ▶ becomes E ▶), so a quick
// double tap lands on the flipped button and undoes the first tap: a sleep that starts and stops,
// or a feed that switches side and back. A tap on a circle that differs from the previous one on
// that circle, inside this window, is that bounce and is ignored. The same tap twice goes through:
// the log already ignores starting what is running.
const TIMER_TAP_WINDOW_MS = 600;

function timerTapKey(action: QuickAction): string {
  return action.type === "start-side" ? `start-side-${action.side}` : action.type;
}

export function useTimerTapGuard() {
  const last = useRef<{ orb: string; key: string; at: number } | null>(null);
  // True when the tap should go through; it also records the tap for the next call.
  return (action: QuickAction, orb: string): boolean => {
    const at = Date.now();
    const key = timerTapKey(action);
    const previous = last.current;
    if (
      previous &&
      previous.orb === orb &&
      previous.key !== key &&
      at - previous.at >= 0 &&
      at - previous.at < TIMER_TAP_WINDOW_MS
    ) {
      return false;
    }
    last.current = { orb, key, at };
    return true;
  };
}
