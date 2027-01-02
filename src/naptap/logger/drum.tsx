"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { copiesFor, homeIndex, loops, nearestIndex, recentredIndex, wrap } from "./wheel-loop.ts";

/** One number a wheel can land on is this tall; the wheel shows five of them. */
const ITEM_PX = 44;
const OPEN_EVENT = "naptap-drum-open";

export const pad2 = (value: number) => String(value).padStart(2, "0");

/**
 * Whether a drum is open. Opening one closes the others, so only one set of wheels
 * is on the page at a time.
 */
export function useDrum(id: string, defaultOpen = false): [boolean, () => void] {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, onOther);
    if (defaultOpen) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    return () => window.removeEventListener(OPEN_EVENT, onOther);
  }, [id, defaultOpen]);
  function toggle() {
    if (!open) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    setOpen(!open);
  }
  return [open, toggle];
}

/**
 * The wheels of one time or length: they sit in a band, and the number in the band is the pick.
 * They share the whole width between them, so a thumb anywhere on the hour's side turns the hour.
 */
export function Drum({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="naptap-drum" id={id}>
      <div className="naptap-drum-in">
        <div className="naptap-drum-body">{children}</div>
      </div>
    </div>
  );
}

export function WheelSep({ children }: { children: ReactNode }) {
  return (
    <span className="naptap-wheel-sep naptap-serif" aria-hidden="true">
      {children}
    </span>
  );
}

/**
 * A column of numbers from 0 to max that scrolls and snaps, and wraps round: past the last
 * number comes 0 again, as on a phone's own clock. The number in the middle is the value. It
 * is a spinbutton for the keyboard and for a screen reader; the numbers themselves are for
 * the thumb.
 */
export function Wheel({
  id,
  label,
  value,
  max,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fromScroll = useRef(false);
  const programmatic = useRef(false);
  const touching = useRef(false);
  const settle = useRef<number | undefined>(undefined);
  const rest = useRef<number | undefined>(undefined);
  const placedCount = useRef<number | null>(null);
  const target = useRef<number | null>(null);
  const count = max + 1;
  // The row in the band. Only it is drawn as the pick: a short wheel shows two copies of the
  // same number at once, and both lit would read as two picks.
  const [centre, setCentre] = useState<number | null>(null);
  const loop = loops(count);
  const lit = centre === null ? homeIndex(value, count) : loop ? nearestIndex(centre, value, count) : value;
  const indices = Array.from({ length: count * copiesFor(count) }, (_, index) => index);

  // A value that did not come from the thumb's own scroll moves the wheel to it. Scrolling
  // the wheel to the value it just reported would fight the momentum of the gesture.
  useLayoutEffect(() => {
    const el = ref.current;
    // The first placement, and a wheel whose numbers changed (a cap moved), jump: the copies
    // moved under the wheel, so where it sits says nothing about where the value is.
    const instant = placedCount.current !== count;
    placedCount.current = count;
    if (!el) return;
    if (fromScroll.current && !instant) {
      fromScroll.current = false;
      return;
    }
    fromScroll.current = false;
    const index = instant
      ? homeIndex(value, count)
      : loop
        ? nearestIndex(Math.round(el.scrollTop / ITEM_PX), value, count)
        : value;
    const top = index * ITEM_PX;
    setCentre(index);
    if (Math.abs(el.scrollTop - top) < 1) return;
    // A jump lands on the value, so the scroll it fires reads the value back and changes
    // nothing. Only a smooth scroll passes other numbers on its way, and must not report them.
    if (instant || typeof el.scrollTo !== "function") {
      el.scrollTop = top;
      return;
    }
    // The wheel stays deaf until it arrives, however long the browser takes over a long turn
    // (End from 30 is thirty rows). The timer only lets go of a scroll that never arrives.
    programmatic.current = true;
    target.current = top;
    el.scrollTo({ top, behavior: "smooth" });
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(release, 1500);
  }, [value, count, loop]);

  // The timers are what lower `programmatic`, so cancelling them must lower it too. Otherwise a
  // remount (React Strict Mode in dev) leaves the wheel deaf to scrolling until a click moves it.
  useEffect(
    () => () => {
      window.clearTimeout(settle.current);
      window.clearTimeout(rest.current);
      programmatic.current = false;
      target.current = null;
    },
    [],
  );

  function release() {
    window.clearTimeout(settle.current);
    programmatic.current = false;
    target.current = null;
  }

  // Once the wheel stops, put it back on the same number in the middle copy. Never under a
  // finger: moving the scroll while it is held would jerk the gesture.
  function recentre() {
    const el = ref.current;
    if (!el || !loop || touching.current || programmatic.current) return;
    const index = Math.round(el.scrollTop / ITEM_PX);
    const home = recentredIndex(index, count);
    if (home !== index) el.scrollTop += (home - index) * ITEM_PX;
  }

  function scheduleRecentre() {
    window.clearTimeout(rest.current);
    if (loop) rest.current = window.setTimeout(recentre, 160);
  }

  function onScroll() {
    const el = ref.current;
    if (!el) return;
    if (programmatic.current) {
      if (target.current === null || Math.abs(el.scrollTop - target.current) >= 1) return;
      release();
    }
    scheduleRecentre();
    const index = Math.round(el.scrollTop / ITEM_PX);
    setCentre(index);
    const next = loop ? wrap(index, count) : Math.max(0, Math.min(max, index));
    if (next === value) return;
    fromScroll.current = true;
    if (typeof navigator.vibrate === "function") navigator.vibrate(6);
    onChange(next);
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    let next: number | null = null;
    if (event.key in steps) {
      const moved = value + steps[event.key];
      next = loop ? wrap(moved, count) : Math.max(0, Math.min(max, moved));
    } else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    onChange(next);
  }

  return (
    <div className="naptap-wheel-col">
      <div
        id={id}
        ref={ref}
        className="naptap-wheel"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={pad2(value)}
        onScroll={onScroll}
        onScrollEnd={() => {
          release();
          recentre();
        }}
        onTouchStart={() => {
          // A finger takes the wheel over from a turn still on its way.
          release();
          touching.current = true;
        }}
        onTouchEnd={() => {
          touching.current = false;
          scheduleRecentre();
        }}
        onTouchCancel={() => {
          touching.current = false;
          scheduleRecentre();
        }}
        onKeyDown={onKeyDown}
      >
        {indices.map((index) => {
          const number = index % count;
          return (
            <div
              key={index}
              className={`naptap-wheel-item naptap-serif${index === lit ? " is-on" : ""}`}
              data-value={number}
              aria-hidden="true"
              onClick={() => onChange(number)}
            >
              <span>{pad2(number)}</span>
            </div>
          );
        })}
      </div>
      {unit ? (
        <span className="naptap-wheel-unit" aria-hidden="true">
          {unit}
        </span>
      ) : null}
    </div>
  );
}
