"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  motionKind,
  pickSprings,
  pickSquash,
  TAP_REST,
  type MotionKind,
} from "./springs.ts";

type MotionPrefs = {
  kind: MotionKind;
  reduced: boolean;
  night: boolean;
  springs: ReturnType<typeof pickSprings>;
  squash: { scaleX: number; scaleY: number };
};

const DEFAULT: MotionPrefs = {
  kind: "day",
  reduced: false,
  night: false,
  springs: pickSprings("day"),
  squash: pickSquash("day"),
};

const MotionPrefsContext = createContext<MotionPrefs>(DEFAULT);

export function ensureMatchMedia(): void {
  if (typeof window === "undefined") return;
  if (typeof window.matchMedia === "function") return;
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  });
}

function reducedMotionMatches(): boolean {
  ensureMatchMedia();
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function MotionPrefsProvider({
  night,
  children,
}: {
  night: boolean;
  children: ReactNode;
}) {
  const [reduced, setReduced] = useState(reducedMotionMatches);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const value = useMemo<MotionPrefs>(() => {
    const kind = motionKind({ reduced, night });
    return {
      kind,
      reduced,
      night,
      springs: pickSprings(kind),
      squash: pickSquash(kind),
    };
  }, [reduced, night]);

  return <MotionPrefsContext.Provider value={value}>{children}</MotionPrefsContext.Provider>;
}

export function useMotionPrefs(): MotionPrefs {
  return useContext(MotionPrefsContext);
}

export { TAP_REST };
