import type {
  BreastEntry,
  CustomEntry,
  DaybookEntry,
  DiaperCondition,
  DoseUnit,
  Side,
  SideRun,
} from "../daybook/types.ts";
import { allTextStorable } from "../lib/storable-text.ts";
import { CLOCK_SKEW_MS, MAX_ITEMS_PER_POST, MAX_TEXT_CHARS } from "./limits.ts";
import type { ProposedItem } from "./types.ts";

// The inbox parser (ADR 0002, section 3). It starts from the field rules in `parseEntry`
// (src/daybook/storage.ts) and tightens them: where that parser repairs or trims, this one
// refuses. It returns a normalized entry (instants as UTC ISO strings, fixed field order),
// so the same proposed entry always has the same canonical JSON.

export type EntryResult = { ok: true; entry: DaybookEntry } | { ok: false; error: string };

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

const ISO_WITH_OFFSET =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:(Z)|([+-])(\d{2}):(\d{2}))$/;

/**
 * An ISO-8601 instant that names its offset (`Z` or `±HH:MM`), as milliseconds since the
 * epoch. A string with no offset is null: `Date.parse` would read it in the server's zone,
 * which is not the parent's. An impossible date (30 February, hour 24) is null too.
 */
export function parseInstant(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = ISO_WITH_OFFSET.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  const millisecond = match[7] === undefined ? 0 : Number(match[7].slice(0, 3).padEnd(3, "0"));
  // `Date.UTC` reads years 0 to 99 as 1900 to 1999, and nothing before the epoch is a baby's log.
  if (year < 1970) return null;
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 1 || day > daysInMonth) return null;
  let offsetMs = 0;
  if (match[8] === undefined) {
    const offsetHour = Number(match[10]);
    const offsetMinute = Number(match[11]);
    if (offsetHour > 23 || offsetMinute > 59) return null;
    offsetMs = (offsetHour * 60 + offsetMinute) * 60_000 * (match[9] === "-" ? -1 : 1);
  }
  const ms = Date.UTC(year, month - 1, day, hour, minute, second, millisecond) - offsetMs;
  // An offset can carry the instant back before the epoch (1970-01-01T00:30+01:00).
  return Number.isNaN(ms) || ms < 0 ? null : ms;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 80;
}

/** Reads the instant at `key`: valid, with an offset, and not past the skew budget. */
function instantField(
  value: unknown,
  label: string,
  nowMs: number,
): { ok: true; ms: number; iso: string } | Fail {
  const ms = parseInstant(value);
  if (ms === null) return fail(`${label} must be an ISO-8601 time with an offset (Z or ±HH:MM)`);
  if (ms > nowMs + CLOCK_SKEW_MS) return fail(`${label} is in the future`);
  return { ok: true, ms, iso: new Date(ms).toISOString() };
}

function noteField(value: unknown): { ok: true; note: string } | Fail {
  if (value === undefined) return { ok: true, note: "" };
  if (typeof value !== "string") return fail("note must be text");
  if (value.length > MAX_TEXT_CHARS) return fail(`note is longer than ${MAX_TEXT_CHARS} characters`);
  return { ok: true, note: value };
}

function nameField(value: unknown, label: string): { ok: true; text: string } | Fail {
  if (typeof value !== "string" || !value.trim()) return fail(`${label} is required`);
  const text = value.trim();
  if (text.length > 80) return fail(`${label} is longer than 80 characters`);
  return { ok: true, text };
}

function noPause(value: Record<string, unknown>): Fail | null {
  const pausedMs = value.pausedMs;
  if (pausedMs === undefined || pausedMs === 0) return null;
  return fail("a pause is made on the phone, not proposed");
}

type Interval = { startedAt: string; endedAt: string | null; startMs: number; endMs: number | null };

function intervalFields(value: Record<string, unknown>, nowMs: number): Interval | Fail {
  const start = instantField(value.startedAt, "startedAt", nowMs);
  if (!start.ok) return start;
  if (value.endedAt === undefined || value.endedAt === null) {
    return { startedAt: start.iso, endedAt: null, startMs: start.ms, endMs: null };
  }
  const end = instantField(value.endedAt, "endedAt", nowMs);
  if (!end.ok) return end;
  if (end.ms < start.ms) return fail("endedAt is before startedAt");
  return { startedAt: start.iso, endedAt: end.iso, startMs: start.ms, endMs: end.ms };
}

function parseSleep(value: Record<string, unknown>, id: string, nowMs: number): EntryResult {
  const paused = noPause(value);
  if (paused) return paused;
  const interval = intervalFields(value, nowMs);
  if ("ok" in interval) return interval;
  const note = noteField(value.note);
  if (!note.ok) return note;
  return {
    ok: true,
    entry: {
      id,
      kind: "sleep",
      startedAt: interval.startedAt,
      endedAt: interval.endedAt,
      note: note.note,
    },
  };
}

function parseRun(value: unknown, nowMs: number): { run: SideRun; startMs: number; endMs: number | null } | Fail {
  if (!isRecord(value)) return fail("a run must be an object");
  if (value.side !== "left" && value.side !== "right") return fail("a run needs a side");
  const interval = intervalFields(value, nowMs);
  if ("ok" in interval) return interval;
  return {
    run: { side: value.side as Side, startedAt: interval.startedAt, endedAt: interval.endedAt },
    startMs: interval.startMs,
    endMs: interval.endMs,
  };
}

function parseBreast(value: Record<string, unknown>, id: string, nowMs: number): EntryResult {
  const paused = noPause(value);
  if (paused) return paused;
  const interval = intervalFields(value, nowMs);
  if ("ok" in interval) return interval;
  if (!Array.isArray(value.runs) || value.runs.length === 0) {
    return fail("a breastfeeding entry needs at least one side run");
  }
  const runs: SideRun[] = [];
  let previousEndMs: number | null = null;
  let previousOpen = false;
  for (const item of value.runs) {
    const parsed = parseRun(item, nowMs);
    if ("ok" in parsed) return parsed;
    if (previousOpen) return fail("only the last run may be open");
    if (parsed.startMs < interval.startMs) return fail("a run starts before the session");
    if (previousEndMs !== null && parsed.startMs < previousEndMs) {
      return fail("runs must be in order");
    }
    if (parsed.endMs !== null && interval.endMs !== null && parsed.endMs > interval.endMs) {
      return fail("a run ends after the session");
    }
    runs.push(parsed.run);
    previousOpen = parsed.endMs === null;
    previousEndMs = parsed.endMs ?? previousEndMs;
  }
  const last = runs[runs.length - 1];
  if (interval.endedAt !== null) {
    if (last.endedAt === null) return fail("a finished session has an open run");
    if (last.endedAt !== interval.endedAt) return fail("endedAt must equal the last run's end");
  } else if (last.endedAt !== null) {
    return fail("an open session needs an open last run");
  }
  const note = noteField(value.note);
  if (!note.ok) return note;
  const entry: BreastEntry = {
    id,
    kind: "breast",
    startedAt: interval.startedAt,
    endedAt: interval.endedAt,
    runs,
    note: note.note,
  };
  return { ok: true, entry };
}

function parseMedicine(value: Record<string, unknown>, id: string, nowMs: number): EntryResult {
  const at = instantField(value.at, "at", nowMs);
  if (!at.ok) return at;
  const name = nameField(value.name, "name");
  if (!name.ok) return name;
  if (value.unit !== "drops" && value.unit !== "ml") return fail("unit must be drops or ml");
  const amount = value.amount;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 10_000) {
    return fail("amount must be above 0 and at most 10000");
  }
  // Not rewritten: more than two decimals is refused, as a note over 3000 characters is.
  const cents = amount * 100;
  if (Math.abs(cents - Math.round(cents)) > 1e-6) return fail("amount has more than two decimals");
  const rounded = Math.round(cents) / 100;
  if (rounded <= 0) return fail("amount must be above 0 and at most 10000");
  const note = noteField(value.note);
  if (!note.ok) return note;
  return {
    ok: true,
    entry: {
      id,
      kind: "medicine",
      at: at.iso,
      name: name.text,
      amount: rounded,
      unit: value.unit as DoseUnit,
      note: note.note,
    },
  };
}

function parseDiaper(value: Record<string, unknown>, id: string, nowMs: number): EntryResult {
  const at = instantField(value.at, "at", nowMs);
  if (!at.ok) return at;
  const condition = value.condition;
  if (condition !== "wet" && condition !== "dirty" && condition !== "both") {
    return fail("condition must be wet, dirty or both");
  }
  const note = noteField(value.note);
  if (!note.ok) return note;
  return {
    ok: true,
    entry: { id, kind: "diaper", at: at.iso, condition: condition as DiaperCondition, note: note.note },
  };
}

function parseHealth(value: Record<string, unknown>, id: string, nowMs: number): EntryResult {
  const at = instantField(value.at, "at", nowMs);
  if (!at.ok) return at;
  const title = nameField(value.title, "title");
  if (!title.ok) return title;
  const note = noteField(value.note);
  if (!note.ok) return note;
  return { ok: true, entry: { id, kind: "health", at: at.iso, title: title.text, note: note.note } };
}

function parseCustom(value: Record<string, unknown>, id: string, nowMs: number): EntryResult {
  if (!isId(value.typeId)) return fail("typeId is required");
  const note = noteField(value.note);
  if (!note.ok) return note;
  let entry: CustomEntry;
  if (value.mode === "instant") {
    const at = instantField(value.at, "at", nowMs);
    if (!at.ok) return at;
    entry = { id, kind: "custom", mode: "instant", typeId: value.typeId, at: at.iso, note: note.note };
  } else if (value.mode === "timer") {
    const interval = intervalFields(value, nowMs);
    if ("ok" in interval) return interval;
    entry = {
      id,
      kind: "custom",
      mode: "timer",
      typeId: value.typeId,
      startedAt: interval.startedAt,
      endedAt: interval.endedAt,
      note: note.note,
    };
  } else {
    return fail("mode must be instant or timer");
  }
  return { ok: true, entry };
}

/**
 * Checks one proposed entry and returns it normalized. `nowMs` is the clock the five-minute
 * skew budget is measured from: the server's at POST, the phone's when it applies.
 */
export function parseProposedEntry(value: unknown, nowMs: number): EntryResult {
  if (!isRecord(value)) return fail("entry must be an object");
  if (!isId(value.id)) return fail("entry.id is required");
  const { id } = value;
  switch (value.kind) {
    case "sleep":
      return parseSleep(value, id, nowMs);
    case "breast":
      return parseBreast(value, id, nowMs);
    case "medicine":
      return parseMedicine(value, id, nowMs);
    case "diaper":
      return parseDiaper(value, id, nowMs);
    case "health":
      return parseHealth(value, id, nowMs);
    case "custom":
      return parseCustom(value, id, nowMs);
    default:
      return fail("kind is not one the Daybook has");
  }
}

/** The text two proposals of the same entry share: equal entries, equal canonical JSON. */
export function canonicalEntry(entry: DaybookEntry): string {
  return JSON.stringify(entry);
}

export type PostBody =
  | { ok: true; items: ProposedItem[] }
  // 413 for more items than one POST may carry, 400 for anything else wrong.
  | { ok: false; status: 400 | 413; error: string };

/** The body of POST /api/inbox: `{ items: [{ id, entry, heard? }] }`. */
export function parsePostBody(text: string, nowMs: number): PostBody {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, error: "the body is not JSON" };
  }
  if (!allTextStorable(value)) {
    return { ok: false, status: 400, error: "text must not contain U+0000 or an unpaired surrogate" };
  }
  if (!isRecord(value) || !Array.isArray(value.items)) {
    return { ok: false, status: 400, error: "the body needs an items list" };
  }
  if (value.items.length === 0) return { ok: false, status: 400, error: "items is empty" };
  if (value.items.length > MAX_ITEMS_PER_POST) {
    return { ok: false, status: 413, error: `more than ${MAX_ITEMS_PER_POST} items` };
  }
  const items: ProposedItem[] = [];
  for (const raw of value.items) {
    if (!isRecord(raw) || !isId(raw.id)) return { ok: false, status: 400, error: "an item needs an id" };
    const parsed = parseProposedEntry(raw.entry, nowMs);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    if (parsed.entry.id !== raw.id) {
      return { ok: false, status: 400, error: "entry.id must equal the item id" };
    }
    if (raw.heard !== undefined) {
      if (typeof raw.heard !== "string") return { ok: false, status: 400, error: "heard must be text" };
      if (raw.heard.length > MAX_TEXT_CHARS) {
        return { ok: false, status: 400, error: `heard is longer than ${MAX_TEXT_CHARS} characters` };
      }
    }
    items.push({
      id: raw.id,
      entry: parsed.entry,
      ...(typeof raw.heard === "string" ? { heard: raw.heard } : {}),
    });
  }
  return { ok: true, items };
}
