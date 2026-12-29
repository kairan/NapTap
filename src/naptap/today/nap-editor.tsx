"use client";

import { useState } from "react";
import {
  napEditProblem,
  type NapEdit,
  type PlannedNap,
} from "@/naptap/domain/day-plan.ts";
import { startOfDay } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { Drum, useDrum, Wheel, WheelSep } from "@/naptap/logger/drum.tsx";
import { clockText, lengthText, napProblemText } from "./day-plan-labels.ts";

const MINUTE_MS = 60_000;

function atClock(now: number, hour: number, minute: number): number {
  const at = startOfDay(new Date(now));
  at.setHours(hour, minute);
  return at.getTime();
}

function Chip({
  id,
  label,
  shown,
  open,
  onToggle,
}: {
  id: string;
  label: string;
  shown: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="naptap-plan-field">
      <span>{label}</span>
      <button
        type="button"
        id={id}
        className="naptap-edit-chip naptap-edit-time naptap-tabular"
        aria-expanded={open}
        aria-controls={`${id}-drum`}
        aria-label={`${label}, ${shown}`}
        onClick={onToggle}
      >
        <span className="naptap-edit-shown">{shown}</span>
      </button>
    </div>
  );
}

/**
 * The wheels under a nap not over yet. Each turn moves the plan at once, so the parent sees the night
 * follow; a time the nap cannot take leaves the plan as it was and says why. A running nap has only
 * its length to try: its start is in the log.
 */
export function NapEditor({
  id,
  nap,
  now,
  locale,
  onTry,
}: {
  id: string;
  nap: PlannedNap;
  now: number;
  locale: Locale;
  onTry: (edit: NapEdit) => void;
}) {
  const [startOpen, toggleStart] = useDrum(`${id}-start`);
  const [lengthOpen, toggleLength] = useDrum(`${id}-length`, true);
  // Only the figures the plan did not take; the rest is read from the plan, which the clock and the
  // other naps move. Once the plan has moved so that they would fit, they are forgotten.
  const [refused, setRefused] = useState<NapEdit>({});
  const inPlan = { startMs: nap.startMs, lengthMs: nap.sleepMs };
  // The plan's own hours are never refused: late in the day it may put a nap past midnight itself.
  const held = refused.startMs !== undefined || refused.lengthMs !== undefined;
  const problem = held ? napEditProblem(nap, { ...inPlan, ...refused }, new Date(now)) : null;
  if (held && problem === null) setRefused({});
  const shown = problem ? { ...inPlan, ...refused } : inPlan;
  const startsLater = nap.state === "planned";
  const start = new Date(shown.startMs);
  const minutes = Math.round(shown.lengthMs / MINUTE_MS);

  function change(moved: NapEdit) {
    // Only what moved is sent, so a nap given a length still follows the nap before it.
    const edit = problem ? { ...refused, ...moved } : moved;
    if (napEditProblem(nap, { ...inPlan, ...edit }, new Date(now))) {
      setRefused(edit);
      return;
    }
    setRefused({});
    onTry(edit);
  }

  return (
    <div className="naptap-plan-editor" id={id}>
      <Chip
        id={`${id}-length`}
        label={t(locale, "plan.length")}
        shown={lengthText(shown.lengthMs)}
        open={lengthOpen}
        onToggle={toggleLength}
      />
      {lengthOpen ? (
        <Drum id={`${id}-length-drum`}>
          <Wheel
            id={`${id}-length-hour`}
            label={t(locale, "pick.hour")}
            value={Math.floor(minutes / 60)}
            max={23}
            unit="h"
            onChange={(hours) => change({ lengthMs: (hours * 60 + (minutes % 60)) * MINUTE_MS })}
          />
          <Wheel
            id={`${id}-length-minute`}
            label={t(locale, "pick.minute")}
            value={minutes % 60}
            max={59}
            unit="min"
            onChange={(rest) => change({ lengthMs: (Math.floor(minutes / 60) * 60 + rest) * MINUTE_MS })}
          />
        </Drum>
      ) : null}
      {startsLater ? (
        <Chip
          id={`${id}-start`}
          label={t(locale, "plan.start")}
          shown={clockText(shown.startMs)}
          open={startOpen}
          onToggle={toggleStart}
        />
      ) : null}
      {startsLater && startOpen ? (
        <Drum id={`${id}-start-drum`}>
          <Wheel
            id={`${id}-start-hour`}
            label={t(locale, "pick.hour")}
            value={start.getHours()}
            max={23}
            onChange={(hour) => change({ startMs: atClock(now, hour, start.getMinutes()) })}
          />
          <WheelSep>:</WheelSep>
          <Wheel
            id={`${id}-start-minute`}
            label={t(locale, "pick.minute")}
            value={start.getMinutes()}
            max={59}
            onChange={(minute) => change({ startMs: atClock(now, start.getHours(), minute) })}
          />
        </Drum>
      ) : null}
      {problem ? (
        <p role="alert" className="naptap-edit-problem">
          {napProblemText(problem, nap.startMs - nap.awakeBeforeMs, locale)}
        </p>
      ) : null}
    </div>
  );
}
