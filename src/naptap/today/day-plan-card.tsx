"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import type { DayPlan, NapEdit, PlannedNap, PlannedNight } from "@/naptap/domain/day-plan.ts";
import { formatSpan, type RoutineValues } from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import { ActivityGlyph, WakeGlyph } from "@/naptap/ui/activity-glyph.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import { clockText, lengthText, napLeftText } from "./day-plan-labels.ts";
import { NapEditor } from "./nap-editor.tsx";

type State = PlannedNap["state"];

/** How much of a stretch has gone by, 0 to 1. */
function passed(fromMs: number, toMs: number, now: number): number {
  if (now <= fromMs) return 0;
  return now >= toMs ? 1 : (now - fromMs) / (toMs - fromMs);
}

/** One stretch of the path, filled as far as the day has gone. */
function Line({ at, isNow }: { at: number; isNow: boolean }) {
  return (
    <span className="naptap-plan-line" style={{ "--at": at } as CSSProperties}>
      {isNow ? <span className="naptap-plan-dot" /> : null}
    </span>
  );
}

function Now({ locale }: { locale: Locale }) {
  return <span className="naptap-plan-now">{t(locale, "plan.now")}</span>;
}

/**
 * Time awake before a sleep. Now is on it when it has begun and that sleep has not. A nap still
 * running at the minute it is due to end keeps now on itself.
 */
function Awake({
  toMs,
  ms,
  previous,
  next,
  now,
  locale,
}: {
  toMs: number;
  ms: number;
  previous: State | undefined;
  next: State;
  now: number;
  locale: Locale;
}) {
  const fromMs = toMs - ms;
  const isNow = previous !== "running" && next === "planned" && now >= fromMs;
  return (
    <li className="naptap-plan-awake">
      <span className="naptap-plan-time">{isNow ? <Now locale={locale} /> : null}</span>
      <span className="naptap-plan-track" aria-hidden="true">
        <Line at={passed(fromMs, toMs, now)} isNow={isNow} />
      </span>
      <span className="naptap-plan-quiet">{fill(t(locale, "plan.awake"), { time: lengthText(ms) })}</span>
    </li>
  );
}

/** The pencil on a row that opens, unless a stop has its place, and what a tap does, for a screen reader. */
function Opens({
  message,
  pencil = true,
  locale,
}: {
  message: "plan.change" | "plan.edit";
  pencil?: boolean;
  locale: Locale;
}) {
  return (
    <>
      {pencil ? <Pencil aria-hidden="true" /> : null}
      <span className="sr-only">{t(locale, message)}</span>
    </>
  );
}

/** When a sleep ends, with its length beside it while it runs: the stop has the row's end. */
function Until({ endMs, sleepMs, running, locale }: { endMs: number; sleepMs: number; running: boolean; locale: Locale }) {
  const length = <b className="naptap-plan-length">{lengthText(sleepMs)}</b>;
  const until = fill(t(locale, "plan.until"), { time: clockText(endMs) });
  return running ? (
    <span className="naptap-plan-until">
      {until} · {length}
    </span>
  ) : (
    <>
      <span className="naptap-plan-until">{until}</span>
      {length}
    </>
  );
}

/** The sleep running now: its block breathes, and the stop beside it wakes the baby. */
function Running({ locale, onWake, children }: { locale: Locale; onWake: () => void; children: ReactNode }) {
  return (
    <div className="naptap-plan-running naptap-kind-sleep">
      {children}
      {/* Not alive: the block breathes, and two pulses in one card are one too many. */}
      <LogButton
        className="naptap-item-stop"
        data-action="stop-timer"
        aria-label={t(locale, "action.woke")}
        glyph="stop"
        running
        alive={false}
        onClick={onWake}
      />
    </div>
  );
}

function Nap({
  nap,
  index,
  now,
  locale,
  open,
  onToggle,
  onEdit,
  onTry,
  onWake,
}: {
  nap: PlannedNap;
  index: number;
  now: number;
  locale: Locale;
  open: boolean;
  onToggle: () => void;
  onEdit: (id: string) => void;
  onTry: (edit: NapEdit) => void;
  onWake: () => void;
}) {
  const { entryId } = nap;
  const running = nap.state === "running";
  const planned = nap.state === "planned";
  const n = index + 1;
  const editorId = `plan-nap-${n}`;
  const row = useRef<HTMLLIElement>(null);
  // The wheels push the night down the page, and the night is what the parent turns them to see:
  // bring the nap to the top, so both are on screen.
  useEffect(() => {
    if (!open) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    row.current?.scrollIntoView?.({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [open]);
  const body: ReactNode = (
    <>
      <span className="naptap-plan-name">{fill(t(locale, "plan.nap"), { n: String(n) })}</span>
      {running ? null : <span className="sr-only">{t(locale, planned ? "plan.due" : "plan.done")}</span>}
      <Until endMs={nap.endMs} sleepMs={nap.sleepMs} running={running} locale={locale} />
    </>
  );
  const wheelsRow = (
    <button
      type="button"
      className="naptap-plan-block"
      aria-expanded={open}
      aria-controls={editorId}
      onClick={onToggle}
    >
      {body}
      <Opens message="plan.change" pencil={!running} locale={locale} />
    </button>
  );
  return (
    <li ref={row} className="naptap-plan-sleep" data-state={nap.state}>
      <span className="naptap-plan-time">
        <b>{clockText(nap.startMs)}</b>
        {running ? <Now locale={locale} /> : null}
      </span>
      <span className="naptap-plan-track" aria-hidden="true">
        <Line at={nap.state === "done" ? 1 : passed(nap.startMs, nap.endMs, now)} isNow={running} />
      </span>
      {entryId === null || running ? (
        <div className="naptap-plan-tryable">
          {running ? (
            <Running locale={locale} onWake={onWake}>
              {wheelsRow}
            </Running>
          ) : (
            wheelsRow
          )}
          {/* Keyed by state: what the wheels refused for a nap still due says nothing of it once it runs. */}
          {open ? (
            <NapEditor key={nap.state} id={editorId} nap={nap} now={now} locale={locale} onTry={onTry} />
          ) : null}
          {open && entryId !== null ? (
            <button type="button" className="naptap-form-link" onClick={() => onEdit(entryId)}>
              {t(locale, "plan.openLog")}
            </button>
          ) : null}
        </div>
      ) : (
        <button type="button" className="naptap-plan-block" onClick={() => onEdit(entryId)}>
          {body}
          <Opens message="plan.edit" locale={locale} />
        </button>
      )}
    </li>
  );
}

/** Where the path ends. Its hour is what the parent comes for, so it leads the block. */
function Night({
  night,
  nightMs,
  now,
  locale,
  onEdit,
  onWake,
}: {
  night: PlannedNight;
  nightMs: number;
  now: number;
  locale: Locale;
  onEdit: (id: string) => void;
  onWake: () => void;
}) {
  const { entryId, asleep } = night;
  const body: ReactNode = (
    <>
      <span className="naptap-plan-name">{t(locale, "sleep.kind.night")}</span>
      {night.started ? null : <span className="sr-only">{t(locale, "plan.dueNight")}</span>}
      <b className="naptap-plan-hour" data-testid="plan-night">
        {clockText(night.startMs)}
      </b>
      <Until endMs={night.endMs} sleepMs={nightMs} running={asleep} locale={locale} />
    </>
  );
  const entryRow =
    entryId === null ? null : (
      <button type="button" className="naptap-plan-block" onClick={() => onEdit(entryId)}>
        {body}
        <Opens message="plan.edit" pencil={!asleep} locale={locale} />
      </button>
    );
  return (
    <li className="naptap-plan-sleep naptap-plan-night" data-state={night.started ? "running" : "planned"}>
      <span className="naptap-plan-time">{night.started ? <Now locale={locale} /> : null}</span>
      <span className="naptap-plan-track" aria-hidden="true">
        <ActivityGlyph kind="sleep" sleep={{ kind: "night", running: false }} size="row" />
        <Line at={passed(night.startMs, night.endMs, now)} isNow={night.started} />
      </span>
      {asleep ? (
        <Running locale={locale} onWake={onWake}>
          {entryRow}
        </Running>
      ) : (
        (entryRow ?? <span className="naptap-plan-block">{body}</span>)
      )}
    </li>
  );
}

/**
 * Today as a path from waking to the night, with now on it. What is logged (the wake-up, a nap
 * that is over, a night begun) opens its entry. A nap running or still due opens its wheels, so the
 * parent can try a longer or a later one and read what it does to the night. The sleep running now
 * has a stop.
 */
export function DayPlanCard({
  plan,
  values,
  now,
  locale,
  onEdit,
  onTry,
  onWake,
}: {
  plan: Extract<DayPlan, { kind: "plan" }>;
  values: RoutineValues;
  now: number;
  locale: Locale;
  onEdit: (id: string) => void;
  /** A nap tried with another start or length, by its place in the day. */
  onTry: (index: number, edit: NapEdit) => void;
  /** Ends the sleep that is running. */
  onWake: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const { naps, night, totals } = plan;
  const flipTap = useFlipTap();
  // Once stopped, the sleep's own row is under the finger: a double tap on the stop must not open its
  // entry. The wheels stay out of it: they open beside a stop that is still there, and the guard would
  // drop a stop tapped right after them.
  const guarded = (row: string, tap: "open" | "stop", act: () => void) => () => {
    if (flipTap(`plan-${row}`, tap)) act();
  };
  return (
    <div className="naptap-glass naptap-plan">
      <ol className="naptap-tabular">
        <li className="naptap-plan-wake">
          <b className="naptap-plan-time">{clockText(plan.wakeMs)}</b>
          <span className="naptap-plan-track" aria-hidden="true">
            <WakeGlyph />
          </span>
          <button type="button" className="naptap-plan-wake-open" onClick={() => onEdit(plan.wakeEntryId)}>
            {t(locale, "plan.wake")}
            <Opens message="plan.edit" locale={locale} />
          </button>
        </li>
        {/* Keyed by place: a nap being tried changes its start, and must keep its open wheels. */}
        {naps.flatMap((nap, index) => [
          <Awake
            key={`awake-${index}`}
            toMs={nap.startMs}
            ms={nap.awakeBeforeMs}
            previous={naps[index - 1]?.state}
            next={nap.state}
            now={now}
            locale={locale}
          />,
          <Nap
            key={`nap-${index}`}
            nap={nap}
            index={index}
            now={now}
            locale={locale}
            open={open === index}
            onToggle={() => setOpen(open === index ? null : index)}
            onEdit={(id) => guarded(`nap-${index}`, "open", () => onEdit(id))()}
            onTry={(edit) => onTry(index, edit)}
            onWake={guarded(`nap-${index}`, "stop", onWake)}
          />,
        ])}
        <Awake
          toMs={night.startMs}
          ms={night.awakeBeforeMs}
          previous={naps.at(-1)?.state}
          next={night.started ? "running" : "planned"}
          now={now}
          locale={locale}
        />
        <Night
          night={night}
          nightMs={totals.nightMs}
          now={now}
          locale={locale}
          onEdit={(id) => guarded("night", "open", () => onEdit(id))()}
          onWake={guarded("night", "stop", onWake)}
        />
      </ol>
      <dl className="naptap-plan-sums naptap-tabular">
        {values.napTotal ? (
          <div>
            <dt>{t(locale, "plan.naps")}</dt>
            <dd>
              <b>{lengthText(totals.napMs)}</b> <small>{napLeftText(totals.napMs, values.napTotal, locale)}</small>
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{t(locale, "plan.day")}</dt>
          <dd>
            <b>{lengthText(totals.dayMs)}</b>{" "}
            <small>{fill(t(locale, "plan.reference"), { value: formatSpan("totalSleep", values.totalSleep) })}</small>
          </dd>
        </div>
      </dl>
    </div>
  );
}
