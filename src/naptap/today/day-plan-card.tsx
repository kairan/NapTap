"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { DayPlan, NapEdit, PlannedNap, PlannedNight } from "@/naptap/domain/day-plan.ts";
import { formatSpan, type RoutineValues } from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import { ActivityGlyph, WakeGlyph } from "@/naptap/ui/activity-glyph.tsx";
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

/** The pencil on a row that opens, and what a tap on it does, for a screen reader. */
function Opens({ message, locale }: { message: "plan.change" | "plan.edit"; locale: Locale }) {
  return (
    <>
      <Pencil aria-hidden="true" />
      <span className="sr-only">{t(locale, message)}</span>
    </>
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
}: {
  nap: PlannedNap;
  index: number;
  now: number;
  locale: Locale;
  open: boolean;
  onToggle: () => void;
  onEdit: (id: string) => void;
  onTry: (edit: NapEdit) => void;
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
      <span className="naptap-plan-until">{fill(t(locale, "plan.until"), { time: clockText(nap.endMs) })}</span>
      <b className="naptap-plan-length">{lengthText(nap.sleepMs)}</b>
    </>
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
          <button
            type="button"
            className="naptap-plan-block"
            aria-expanded={open}
            aria-controls={editorId}
            onClick={onToggle}
          >
            {body}
            <Opens message="plan.change" locale={locale} />
          </button>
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
}: {
  night: PlannedNight;
  nightMs: number;
  now: number;
  locale: Locale;
  onEdit: (id: string) => void;
}) {
  const { entryId } = night;
  const body: ReactNode = (
    <>
      <span className="naptap-plan-name">{t(locale, "sleep.kind.night")}</span>
      {night.started ? null : <span className="sr-only">{t(locale, "plan.dueNight")}</span>}
      <b className="naptap-plan-hour" data-testid="plan-night">
        {clockText(night.startMs)}
      </b>
      <span className="naptap-plan-until">{fill(t(locale, "plan.until"), { time: clockText(night.endMs) })}</span>
      <b className="naptap-plan-length">{lengthText(nightMs)}</b>
    </>
  );
  return (
    <li className="naptap-plan-sleep naptap-plan-night" data-state={night.started ? "running" : "planned"}>
      <span className="naptap-plan-time">{night.started ? <Now locale={locale} /> : null}</span>
      <span className="naptap-plan-track" aria-hidden="true">
        <ActivityGlyph kind="sleep" sleep={{ kind: "night", running: false }} size="row" />
        <Line at={passed(night.startMs, night.endMs, now)} isNow={night.started} />
      </span>
      {entryId === null ? (
        <span className="naptap-plan-block">{body}</span>
      ) : (
        <button type="button" className="naptap-plan-block" onClick={() => onEdit(entryId)}>
          {body}
          <Opens message="plan.edit" locale={locale} />
        </button>
      )}
    </li>
  );
}

/**
 * Today as a path from waking to the night, with now on it. What is logged (the wake-up, a nap
 * that is over, a night begun) opens its entry. A nap running or still due opens its wheels, so the
 * parent can try a longer or a later one and read what it does to the night.
 */
export function DayPlanCard({
  plan,
  values,
  now,
  locale,
  onEdit,
  onTry,
}: {
  plan: Extract<DayPlan, { kind: "plan" }>;
  values: RoutineValues;
  now: number;
  locale: Locale;
  onEdit: (id: string) => void;
  /** A nap tried with another start or length, by its place in the day. */
  onTry: (index: number, edit: NapEdit) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const { naps, night, totals } = plan;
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
            onEdit={onEdit}
            onTry={(edit) => onTry(index, edit)}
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
        <Night night={night} nightMs={totals.nightMs} now={now} locale={locale} onEdit={onEdit} />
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
