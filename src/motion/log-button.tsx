"use client";

import * as m from "motion/react-m";
import {
  useCallback,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { TAP_REST, useMotionPrefs } from "./prefs.tsx";
import { TimerGlyph } from "./timer-glyph.tsx";

export type LogButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Marks a running timer (`data-running`, for the orb ring). */
  running?: boolean;
  /**
   * Quiet pulse while a timer runs. Defaults to `running`. Pass false on the
   * orbs — they already breathe through CSS.
   */
  alive?: boolean;
  /** Play (start) or stop square, morphing with the spring when this flips. */
  glyph?: "start" | "stop";
  children?: ReactNode;
};

function isActivateKey(key: string): boolean {
  return key === " " || key === "Enter";
}

/**
 * The log control itself. Squash lives on an inner visual so the button's
 * layout box — and a second tap — never shrink. The click handler is the
 * caller's; nothing here waits for the spring.
 */
export function LogButton({
  running = false,
  alive,
  glyph,
  className,
  children,
  disabled,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onBlur,
  onKeyDown,
  onKeyUp,
  ...props
}: LogButtonProps) {
  const { reduced, springs, squash } = useMotionPrefs();
  const [pressed, setPressed] = useState(false);

  const pressOn = useCallback(() => {
    if (disabled || reduced) return;
    setPressed(true);
  }, [disabled, reduced]);

  const pressOff = useCallback(() => {
    setPressed(false);
  }, []);

  return (
    <button
      {...props}
      type={props.type ?? "button"}
      disabled={disabled}
      className={["log-press", className].filter(Boolean).join(" ")}
      data-running={running ? "" : undefined}
      data-log-alive={(alive ?? running) && !reduced ? "" : undefined}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerDown?.(event);
        if (event.button === 0) pressOn();
      }}
      onPointerUp={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerUp?.(event);
        pressOff();
      }}
      onPointerCancel={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerCancel?.(event);
        pressOff();
      }}
      onPointerLeave={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerLeave?.(event);
        // No pointer capture: a release outside never reaches onPointerUp, and
        // the browser cancels the click, so the squash must end here.
        pressOff();
      }}
      onBlur={(event) => {
        onBlur?.(event);
        pressOff();
      }}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        onKeyDown?.(event);
        if (isActivateKey(event.key)) pressOn();
      }}
      onKeyUp={(event: KeyboardEvent<HTMLButtonElement>) => {
        onKeyUp?.(event);
        if (isActivateKey(event.key)) pressOff();
      }}
    >
      <m.span
        className="log-press-visual"
        initial={false}
        animate={pressed ? squash : TAP_REST}
        transition={pressed ? springs.tap : springs.release}
      >
        {glyph ? <TimerGlyph mode={glyph} /> : null}
        {children}
      </m.span>
    </button>
  );
}
