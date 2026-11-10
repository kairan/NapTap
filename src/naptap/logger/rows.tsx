"use client";

import type { ReactNode } from "react";
import {
  formatClock,
  formatDayStamp,
  formatExactDuration,
  fromDatetimeLocal,
  secondsUnit,
} from "@/naptap/domain/time.ts";
import { Drum, useDrum, Wheel, WheelSep, pad2 } from "./drum.tsx";
import { t } from "@/naptap/i18n.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "@/naptap/domain/note-counter.ts";
import type { Locale } from "@/naptap/domain/types.ts";

export function Card({ children }: { children: ReactNode }) {
  return <div className="naptap-glass naptap-edit-card">{children}</div>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="naptap-edit-row">
      <span className="naptap-edit-label">{label}</span>
      <div className="naptap-edit-value">{children}</div>
    </div>
  );
}

/**
 * A date and a time of day. The browser's own datetime picker follows the phone's
 * 12 or 24 hour setting, so the time is picked on two wheels of 24 hour numbers that
 * open under the row. The date stays the phone's own date picker, laid over its chip.
 */
export function StampRow({
  id,
  label,
  value,
  locale,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  locale: Locale;
  onChange: (value: string) => void;
}) {
  const [open, toggle] = useDrum(id);
  const date = fromDatetimeLocal(value);
  const day = value.slice(0, 10);
  const hour = date ? date.getHours() : 0;
  const minute = date ? date.getMinutes() : 0;
  const compose = (nextDay: string, nextHour: number, nextMinute: number) =>
    nextDay ? `${nextDay}T${pad2(nextHour)}:${pad2(nextMinute)}` : "";
  return (
    <>
      <div className="naptap-edit-row" role="group" aria-label={label}>
        <span className="naptap-edit-label">{label}</span>
        <span className="naptap-edit-value">
          <span className="naptap-edit-chip naptap-edit-over">
            <span className="naptap-edit-shown">{date ? formatDayStamp(date, locale) : "—"}</span>
            <input
              id={id}
              type="date"
              aria-label={t(locale, "pick.date")}
              value={day}
              onChange={(event) => onChange(compose(event.target.value, hour, minute))}
              onClick={(event) => {
                // A desktop browser only opens its calendar from the input's tiny icon; a tap
                // anywhere on the chip should open it, as it does on a phone.
                try {
                  event.currentTarget.showPicker?.();
                } catch {
                  // Not supported or not allowed here: the input itself still works.
                }
              }}
            />
          </span>
          <button
            type="button"
            id={`${id}-time`}
            className="naptap-edit-chip naptap-edit-time"
            aria-expanded={open}
            aria-controls={`${id}-drum`}
            aria-label={`${label}, ${t(locale, "pick.time")}`}
            disabled={!day}
            onClick={toggle}
          >
            <span className="naptap-edit-shown">{date ? formatClock(date) : "—"}</span>
          </button>
        </span>
      </div>
      {open && day ? (
        <Drum id={`${id}-drum`}>
          <Wheel
            id={`${id}-hour`}
            label={t(locale, "pick.hour")}
            value={hour}
            max={23}
            onChange={(next) => onChange(compose(day, next, minute))}
          />
          <WheelSep>:</WheelSep>
          <Wheel
            id={`${id}-minute`}
            label={t(locale, "pick.minute")}
            value={minute}
            max={59}
            onChange={(next) => onChange(compose(day, hour, next))}
          />
        </Drum>
      ) : null}
    </>
  );
}

/**
 * An instant the form works out rather than asks for, such as the end of a feed (its start plus
 * the sides and the pause). Plain text, not chips, so it does not look like something to tap.
 */
export function EndRow({ label, at, locale }: { label: string; at: string; locale: Locale }) {
  const date = new Date(at);
  return (
    <Row label={label}>
      <span className="naptap-edit-derived naptap-tabular" data-field="derived-end">
        {formatDayStamp(date, locale)} · {formatClock(date)}
      </span>
    </Row>
  );
}

/**
 * A length of time: hours, minutes and seconds on three wheels that open under the row.
 * With maxMs the wheels stop at that length, so a pause cannot be longer than what it
 * sits inside.
 */
export function DurationRow({
  id,
  label,
  valueMs,
  maxMs,
  locale,
  onChange,
}: {
  id: string;
  label: string;
  valueMs: number;
  maxMs?: number;
  locale: Locale;
  onChange: (ms: number) => void;
}) {
  const [open, toggle] = useDrum(id);
  const capSeconds =
    maxMs === undefined ? 23 * 3600 + 59 * 60 + 59 : Math.max(0, Math.floor(maxMs / 1000));
  const totalSeconds = Math.min(capSeconds, Math.max(0, Math.floor(valueMs / 1000)));
  const hours = Math.min(23, Math.floor(totalSeconds / 3600));
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const capHours = Math.min(23, Math.floor(capSeconds / 3600));
  const capMinutes = Math.floor((capSeconds % 3600) / 60);
  const minuteMax = hours >= capHours ? capMinutes : 59;
  const secondMax = hours >= capHours && minutes >= capMinutes ? capSeconds % 60 : 59;
  const compose = (h: number, m: number, s: number) =>
    Math.min(capSeconds, (h * 60 + m) * 60 + s) * 1000;
  return (
    <>
      <div className="naptap-edit-row" role="group" aria-label={label}>
        <span className="naptap-edit-label">{label}</span>
        <span className="naptap-edit-value">
          <button
            type="button"
            id={id}
            className="naptap-edit-chip naptap-edit-time naptap-tabular"
            aria-expanded={open}
            aria-controls={`${id}-drum`}
            onClick={toggle}
          >
            <span className="naptap-edit-shown">{formatExactDuration(valueMs, locale)}</span>
          </button>
        </span>
      </div>
      {open ? (
        <Drum id={`${id}-drum`}>
          <Wheel
            id={`${id}-hour`}
            label={t(locale, "pick.hour")}
            value={hours}
            max={capHours}
            unit="h"
            onChange={(next) => onChange(compose(next, minutes, seconds))}
          />
          <Wheel
            id={`${id}-minute`}
            label={t(locale, "pick.minute")}
            value={minutes}
            max={minuteMax}
            unit="min"
            onChange={(next) => onChange(compose(hours, next, seconds))}
          />
          <Wheel
            id={`${id}-second`}
            label={t(locale, "pick.second")}
            value={seconds}
            max={secondMax}
            unit={secondsUnit(locale)}
            onChange={(next) => onChange(compose(hours, minutes, next))}
          />
        </Drum>
      ) : null}
    </>
  );
}

export function NoteRow({
  locale,
  value,
  onChange,
}: {
  locale: Locale;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="naptap-edit-note">
      <label htmlFor="sky-edit-note" className="naptap-edit-label">
        {t(locale, "card.notes")}
      </label>
      <textarea
        id="sky-edit-note"
        value={value}
        rows={2}
        onChange={(event) => onChange(event.target.value.slice(0, NOTE_MAX_LENGTH))}
      />
      <small>{noteCounterLabel(value.length)}</small>
    </div>
  );
}
