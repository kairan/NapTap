"use client";

import * as m from "motion/react-m";
import { TAP_REST, useMotionPrefs } from "./prefs.tsx";

/**
 * Play triangle ↔ stop square, same four-point path so Motion can morph `d`.
 * View box is 24×24, matching the 18px slot `.naptap-button svg` already uses.
 */
const PLAY =
  "M8.2 6.1 L18.8 12 L18.8 12 L8.2 17.9 Z";
const STOP =
  "M7 7 L17 7 L17 17 L7 17 Z";

export function TimerGlyph({ mode }: { mode: "start" | "stop" }) {
  const { reduced, springs } = useMotionPrefs();
  return (
    <svg
      className="log-timer-glyph"
      viewBox="0 0 24 24"
      width={18}
      height={18}
      aria-hidden="true"
      data-mode={mode}
    >
      <m.path
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        initial={false}
        d={mode === "start" ? PLAY : STOP}
        animate={{ d: mode === "start" ? PLAY : STOP }}
        transition={reduced ? { duration: 0 } : springs.morph}
        style={reduced ? TAP_REST : undefined}
      />
    </svg>
  );
}
