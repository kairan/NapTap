"use client";

import { fill, t } from "@/naptap/i18n.ts";
import {
  formatRoutineMinutes,
  formatSpan,
  isCountField,
  NAP_COUNT_MAX,
  type RoutineField,
  type Span,
} from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { Drum, useDrum, Wheel } from "@/naptap/logger/drum.tsx";

/** The wheels of one figure: hours and minutes, or a count of naps. */
export function Wheels({
  id,
  field,
  value,
  locale,
  onChange,
}: {
  id: string;
  field: RoutineField;
  value: number;
  locale: Locale;
  onChange: (value: number) => void;
}) {
  if (isCountField(field)) {
    return (
      <Drum id={`${id}-drum`}>
        <Wheel
          id={`${id}-count`}
          label={t(locale, "routine.count")}
          value={value}
          max={NAP_COUNT_MAX}
          onChange={onChange}
        />
      </Drum>
    );
  }
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return (
    <Drum id={`${id}-drum`}>
      <Wheel
        id={`${id}-hour`}
        label={t(locale, "pick.hour")}
        value={hours}
        max={23}
        unit="h"
        onChange={(next) => onChange(next * 60 + minutes)}
      />
      <Wheel
        id={`${id}-minute`}
        label={t(locale, "pick.minute")}
        value={minutes}
        max={59}
        unit="min"
        onChange={(next) => onChange(hours * 60 + next)}
      />
    </Drum>
  );
}

/**
 * One figure of the routine as a range: the lowest and the highest, each a chip that opens its
 * wheels under the row (hours and minutes, or a count of naps). The reference sits under the
 * label, so the parent sees how far their own figure is from it.
 */
export function SpanRow({
  id,
  field,
  label,
  span,
  reference,
  locale,
  onChange,
}: {
  id: string;
  field: RoutineField;
  label: string;
  span: Span;
  reference: Span;
  locale: Locale;
  onChange: (span: Span) => void;
}) {
  const [minOpen, toggleMin] = useDrum(`${id}-min`);
  const [maxOpen, toggleMax] = useDrum(`${id}-max`);
  const shown = (value: number) => (isCountField(field) ? String(value) : formatRoutineMinutes(value));
  const minLabel = t(locale, "routine.min");
  const maxLabel = t(locale, "routine.max");
  return (
    <>
      <div className="naptap-edit-row naptap-routine-row" role="group" aria-label={label}>
        <span className="naptap-edit-label naptap-routine-label">
          {label}
          <small className="naptap-muted">
            {fill(t(locale, "routine.reference"), { value: formatSpan(field, reference) })}
          </small>
        </span>
        <span className="naptap-edit-value">
          <button
            type="button"
            id={`${id}-min`}
            className="naptap-edit-chip naptap-edit-time naptap-tabular"
            aria-expanded={minOpen}
            aria-controls={`${id}-min-drum`}
            aria-label={`${label}, ${minLabel} ${shown(span.min)}`}
            onClick={toggleMin}
          >
            <span className="naptap-edit-shown">{shown(span.min)}</span>
          </button>
          <span aria-hidden="true">–</span>
          <button
            type="button"
            id={`${id}-max`}
            className="naptap-edit-chip naptap-edit-time naptap-tabular"
            aria-expanded={maxOpen}
            aria-controls={`${id}-max-drum`}
            aria-label={`${label}, ${maxLabel} ${shown(span.max)}`}
            onClick={toggleMax}
          >
            <span className="naptap-edit-shown">{shown(span.max)}</span>
          </button>
        </span>
      </div>
      {minOpen ? (
        <Wheels
          id={`${id}-min`}
          field={field}
          value={span.min}
          locale={locale}
          onChange={(min) => onChange({ ...span, min })}
        />
      ) : null}
      {maxOpen ? (
        <Wheels
          id={`${id}-max`}
          field={field}
          value={span.max}
          locale={locale}
          onChange={(max) => onChange({ ...span, max })}
        />
      ) : null}
    </>
  );
}
