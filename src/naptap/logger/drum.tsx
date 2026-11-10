"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/** One number a wheel can land on is this tall; the wheel shows five of them. */
const ITEM_PX = 44;
const OPEN_EVENT = "naptap-drum-open";

export const pad2 = (value: number) => String(value).padStart(2, "0");

/**
 * Whether a drum is open. Opening one closes the others, so only one set of wheels
 * is on the page at a time.
 */
export function useDrum(id: string): [boolean, () => void] {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, onOther);
    return () => window.removeEventListener(OPEN_EVENT, onOther);
  }, [id]);
  function toggle() {
    if (!open) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    setOpen(!open);
  }
  return [open, toggle];
}

/** The drum under a row: its wheels sit in a band, and the number in the band is the pick. */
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
 * A column of numbers from 0 to max that scrolls and snaps. The number in the middle is
 * the value. It is a spinbutton for the keyboard and for a screen reader; the numbers
 * themselves are for the thumb.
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
  const settle = useRef<number | undefined>(undefined);
  const first = useRef(true);
  const numbers = Array.from({ length: max + 1 }, (_, index) => index);

  // A value that did not come from the thumb's own scroll moves the wheel to it. Scrolling
  // the wheel to the value it just reported would fight the momentum of the gesture.
  useLayoutEffect(() => {
    const el = ref.current;
    const instant = first.current;
    first.current = false;
    if (!el) return;
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    const top = value * ITEM_PX;
    if (Math.abs(el.scrollTop - top) < 1) return;
    programmatic.current = true;
    if (instant || typeof el.scrollTo !== "function") el.scrollTop = top;
    else el.scrollTo({ top, behavior: "smooth" });
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      programmatic.current = false;
    }, 450);
  }, [value]);

  // The timer is what lowers `programmatic`, so cancelling it must lower it too. Otherwise a
  // remount (React Strict Mode in dev) leaves the wheel deaf to scrolling until a click moves it.
  useEffect(
    () => () => {
      window.clearTimeout(settle.current);
      programmatic.current = false;
    },
    [],
  );

  function onScroll() {
    const el = ref.current;
    if (!el || programmatic.current) return;
    const next = Math.max(0, Math.min(max, Math.round(el.scrollTop / ITEM_PX)));
    if (next === value) return;
    fromScroll.current = true;
    if (typeof navigator.vibrate === "function") navigator.vibrate(6);
    onChange(next);
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    let next: number | null = null;
    if (event.key in steps) next = value + steps[event.key];
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    onChange(Math.max(0, Math.min(max, next)));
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
        onKeyDown={onKeyDown}
      >
        {numbers.map((number) => (
          <div
            key={number}
            className={`naptap-wheel-item naptap-serif${number === value ? " is-on" : ""}`}
            data-value={number}
            aria-hidden="true"
            onClick={() => onChange(number)}
          >
            {pad2(number)}
          </div>
        ))}
      </div>
      {unit ? (
        <span className="naptap-wheel-unit" aria-hidden="true">
          {unit}
        </span>
      ) : null}
    </div>
  );
}
