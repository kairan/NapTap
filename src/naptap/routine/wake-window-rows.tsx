"use client";

import { fill, t } from "@/naptap/i18n.ts";
import {
  formatRoutineMinutes,
  WAKE_WINDOW_PARTS,
  type Span,
  type WakeWindowPart,
} from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { useDrum } from "@/naptap/logger/drum.tsx";
import { fieldLabel, wakeWindowLabel } from "./labels.ts";
import { Wheels } from "./span-row.tsx";

function WakeWindowRow({
  id,
  part,
  minutes,
  reference,
  locale,
  onChange,
}: {
  id: string;
  part: WakeWindowPart;
  minutes: number;
  reference: number;
  locale: Locale;
  onChange: (minutes: number) => void;
}) {
  const [open, toggle] = useDrum(id);
  const label = wakeWindowLabel(part, locale);
  const shown = formatRoutineMinutes(minutes);
  return (
    <>
      <div className="naptap-edit-row naptap-routine-row">
        <span className="naptap-edit-label naptap-routine-label">
          {label}
          <small className="naptap-muted">
            {fill(t(locale, "routine.reference"), { value: formatRoutineMinutes(reference) })}
          </small>
        </span>
        <span className="naptap-edit-value">
          <button
            type="button"
            id={id}
            className="naptap-edit-chip naptap-edit-time naptap-tabular"
            aria-expanded={open}
            aria-controls={`${id}-drum`}
            aria-label={`${label} ${shown}`}
            onClick={toggle}
          >
            <span className="naptap-edit-shown">{shown}</span>
          </button>
        </span>
      </div>
      {open ? <Wheels id={id} field="wakeWindow" value={minutes} locale={locale} onChange={onChange} /> : null}
    </>
  );
}

/** Janela de sono: the day's first window and the others, one length each, under their one name. */
export function WakeWindowRows({
  id,
  wakeWindow,
  reference,
  locale,
  onChange,
}: {
  id: string;
  wakeWindow: Span;
  reference: Span;
  locale: Locale;
  onChange: (wakeWindow: Span) => void;
}) {
  return (
    <div className="naptap-routine-windows" role="group" aria-labelledby={`${id}-name`}>
      <span id={`${id}-name`} className="naptap-routine-windows-name">
        {fieldLabel("wakeWindow", locale)}
      </span>
      {WAKE_WINDOW_PARTS.map((part) => (
        <WakeWindowRow
          key={part}
          id={`${id}-${part}`}
          part={part}
          minutes={wakeWindow[part]}
          reference={reference[part]}
          locale={locale}
          onChange={(minutes) => onChange({ ...wakeWindow, [part]: minutes })}
        />
      ))}
    </div>
  );
}
