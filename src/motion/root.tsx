"use client";

import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import type { ReactNode } from "react";
import { ensureMatchMedia, MotionPrefsProvider } from "./prefs.tsx";

/**
 * One wrapper for the Daybook: reduced-motion follows the OS, and the animation
 * features load as `domAnimation` (gestures + springs, no drag/layout) so the
 * extra bytes stay small.
 */
export function LogMotionRoot({ night, children }: { night: boolean; children: ReactNode }) {
  ensureMatchMedia();
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <MotionPrefsProvider night={night}>{children}</MotionPrefsProvider>
      </LazyMotion>
    </MotionConfig>
  );
}
