import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { parsePostBody, parseInstant, parseProposedEntry } from "./parse.ts";

// 24 Oct 2026 15:00 in Lisbon (WEST, UTC+1) is 14:00Z.
const NOW = Date.parse("2026-10-24T14:00:00.000Z");

const diaper = (extra: Record<string, unknown> = {}) => ({
  id: "d1",
  kind: "diaper",
  at: "2026-10-24T13:30:00.000Z",
  condition: "wet",
  ...extra,
});

function breast(extra: Record<string, unknown> = {}) {
  return {
    id: "b1",
    kind: "breast",
    startedAt: "2026-10-24T13:45:00.000Z",
    endedAt: "2026-10-24T14:00:00.000Z",
    runs: [{ side: "left", startedAt: "2026-10-24T13:45:00.000Z", endedAt: "2026-10-24T14:00:00.000Z" }],
    ...extra,
  };
}

function rejected(value: unknown, now = NOW): string {
  const result = parseProposedEntry(value, now);
  assert.equal(result.ok, false, JSON.stringify(value));
  return result.ok ? "" : result.error;
}

describe("instants", () => {
  test("need an offset, and read it", () => {
    assert.equal(parseInstant("2026-10-24T14:00:00.000+01:00"), Date.parse("2026-10-24T13:00:00.000Z"));
    assert.equal(parseInstant("2026-10-24T14:00:00Z"), Date.parse("2026-10-24T14:00:00Z"));
    assert.equal(parseInstant("2026-10-24T14:00:00-03:30"), Date.parse("2026-10-24T17:30:00Z"));
    assert.ok(parseInstant("2026-10-24T14:00:00") === null);
    assert.ok(parseInstant("2026-10-24T14:00:00+0100") === null);
    assert.ok(parseInstant("2026-10-24") === null);
    assert.ok(parseInstant(1792846800000) === null);
  });

  test("a year before 1970 is refused, not read as a century later", () => {
    assert.ok(parseInstant("0026-10-24T14:00:00Z") === null);
    assert.ok(parseInstant("1926-10-24T14:00:00Z") === null);
    // An offset can carry an instant back across the epoch.
    assert.ok(parseInstant("1970-01-01T00:30:00+01:00") === null);
    assert.equal(parseInstant("1970-01-01T01:00:00+01:00"), 0);
    assert.equal(parseInstant("1970-01-01T00:00:00Z"), 0);
  });

  test("an impossible date or hour is refused", () => {
    assert.ok(parseInstant("2026-02-30T10:00:00Z") === null);
    assert.ok(parseInstant("2026-10-24T24:00:00Z") === null);
    assert.ok(parseInstant("2026-13-01T00:00:00Z") === null);
    assert.ok(parseInstant("2026-10-24T10:00:00+24:00") === null);
  });
});

describe("any entry", () => {
  test("a timezone-less time is 400; an offset time is stored as UTC", () => {
    assert.match(rejected(diaper({ at: "2026-10-24T14:00:00" })), /offset/);
    const result = parseProposedEntry(diaper({ at: "2026-10-24T14:00:00.000+01:00" }), NOW);
    assert.ok(result.ok);
    assert.equal(result.ok && result.entry.kind === "diaper" && result.entry.at, "2026-10-24T13:00:00.000Z");
  });

  test("five minutes of skew is allowed, more is not", () => {
    assert.ok(parseProposedEntry(diaper({ at: "2026-10-24T14:05:00.000Z" }), NOW).ok);
    assert.match(rejected(diaper({ at: "2026-10-24T14:05:01.000Z" })), /future/);
    assert.match(rejected(diaper({ at: "2026-10-24T14:20:00.000Z" })), /future/);
  });

  test("a note over 3000 characters is 400, not cut; exactly 3000 passes untouched", () => {
    assert.match(rejected(diaper({ note: "x".repeat(3001) })), /note/);
    const result = parseProposedEntry(diaper({ note: "x".repeat(3000) }), NOW);
    assert.ok(result.ok && result.entry.note === "x".repeat(3000));
  });

  test("a note with spaces around it is 400, not trimmed: the log stores notes trimmed", () => {
    assert.match(rejected(diaper({ note: " soft" })), /note/);
    assert.match(rejected(diaper({ note: "soft\n" })), /note/);
    assert.ok(parseProposedEntry(diaper({ note: "soft, then wet" }), NOW).ok);
  });

  test("an unknown kind, a missing id or a non-object is 400", () => {
    rejected({ ...diaper(), kind: "bottle" });
    rejected({ ...diaper(), id: "" });
    rejected({ ...diaper(), id: "x".repeat(81) });
    rejected(null);
    rejected([]);
  });

  test("fields it does not know are left out of the entry", () => {
    const result = parseProposedEntry(diaper({ extra: 1 }), NOW);
    assert.ok(result.ok);
    assert.deepEqual(result.ok && result.entry, { ...diaper(), note: "" });
  });
});

describe("sleep", () => {
  const sleep = (extra: Record<string, unknown> = {}) => ({
    id: "s1",
    kind: "sleep",
    startedAt: "2026-10-24T13:00:00.000+00:00",
    ...extra,
  });

  test("open and finished", () => {
    const open = parseProposedEntry(sleep(), NOW);
    assert.ok(open.ok && open.entry.kind === "sleep" && open.entry.endedAt === null);
    assert.ok(parseProposedEntry(sleep({ endedAt: "2026-10-24T13:30:00Z" }), NOW).ok);
  });

  test("an end before the start is 400", () => {
    rejected(sleep({ endedAt: "2026-10-24T12:00:00Z" }));
  });

  test("pausedMs is refused unless absent or 0", () => {
    assert.ok(parseProposedEntry(sleep({ pausedMs: 0 }), NOW).ok);
    assert.match(rejected(sleep({ pausedMs: 60_000 })), /pause/);
  });
});

describe("breast", () => {
  test("a finished 15 minute feed passes", () => {
    assert.ok(parseProposedEntry(breast(), NOW).ok);
  });

  test("needs at least one run", () => {
    assert.match(rejected(breast({ runs: [] })), /side run/);
    rejected(breast({ runs: undefined }));
  });

  test("a run needs a side; the assistant does not guess one", () => {
    rejected(breast({ runs: [{ startedAt: "2026-10-24T13:45:00Z", endedAt: "2026-10-24T14:00:00Z" }] }));
    rejected(breast({ runs: [{ side: "middle", startedAt: "2026-10-24T13:45:00Z", endedAt: "2026-10-24T14:00:00Z" }] }));
  });

  test("a run may not start before the session or end after it", () => {
    rejected(breast({ runs: [{ side: "left", startedAt: "2026-10-24T13:40:00Z", endedAt: "2026-10-24T14:00:00Z" }] }));
    assert.match(
      rejected(breast({ runs: [{ side: "left", startedAt: "2026-10-24T13:45:00Z", endedAt: "2026-10-24T14:01:00Z" }] })),
      /after the session/,
    );
  });

  test("a run must end after it starts", () => {
    rejected(breast({ runs: [{ side: "left", startedAt: "2026-10-24T13:50:00Z", endedAt: "2026-10-24T13:49:00Z" }] }));
  });

  test("runs are in order and do not overlap", () => {
    const runs = [
      { side: "left", startedAt: "2026-10-24T13:45:00Z", endedAt: "2026-10-24T13:55:00Z" },
      { side: "right", startedAt: "2026-10-24T13:50:00Z", endedAt: "2026-10-24T14:00:00Z" },
    ];
    assert.match(rejected(breast({ runs })), /order/);
    const ordered = [
      runs[0],
      { side: "right", startedAt: "2026-10-24T13:55:00Z", endedAt: "2026-10-24T14:00:00Z" },
    ];
    assert.ok(parseProposedEntry(breast({ runs: ordered }), NOW).ok);
  });

  test("a finished session ends where its last run ends, with no open run", () => {
    assert.match(rejected(breast({ endedAt: "2026-10-24T14:02:00Z" })), /last run/);
    rejected(breast({ runs: [{ side: "left", startedAt: "2026-10-24T13:45:00Z", endedAt: null }] }));
  });

  test("an open session has exactly one open run, the last", () => {
    const open = breast({
      endedAt: null,
      runs: [
        { side: "left", startedAt: "2026-10-24T13:45:00Z", endedAt: "2026-10-24T13:55:00Z" },
        { side: "right", startedAt: "2026-10-24T13:55:00Z", endedAt: null },
      ],
    });
    assert.ok(parseProposedEntry(open, NOW).ok);
    rejected(breast({ endedAt: null }));
    rejected({
      ...open,
      runs: [
        { side: "left", startedAt: "2026-10-24T13:45:00Z", endedAt: null },
        { side: "right", startedAt: "2026-10-24T13:55:00Z", endedAt: null },
      ],
    });
  });

  test("pausedMs is refused", () => {
    rejected(breast({ pausedMs: 5000 }));
  });
});

describe("medicine, diaper, health", () => {
  const medicine = (extra: Record<string, unknown> = {}) => ({
    id: "m1",
    kind: "medicine",
    at: "2026-10-24T13:00:00Z",
    name: "Paracetamol",
    amount: 2.5,
    unit: "ml",
    ...extra,
  });

  test("a dose needs a name, an amount in (0, 10000] and a unit", () => {
    assert.ok(parseProposedEntry(medicine(), NOW).ok);
    assert.ok(parseProposedEntry(medicine({ amount: 10_000 }), NOW).ok);
    rejected(medicine({ name: "  " }));
    rejected(medicine({ name: undefined }));
    rejected(medicine({ name: "x".repeat(81) }));
    rejected(medicine({ amount: 0 }));
    rejected(medicine({ amount: -1 }));
    rejected(medicine({ amount: 10_000.01 }));
    rejected(medicine({ amount: "2" }));
    rejected(medicine({ amount: 0.001 }));
    // Two decimals is the most a dose keeps, and it is not rounded behind the assistant's back.
    assert.match(rejected(medicine({ amount: 1.005 })), /decimals/);
    // No float tolerance: these would show as 1e-9 or 1.000000005, not as a two-decimal dose.
    assert.match(rejected(medicine({ amount: 1e-9 })), /decimals/);
    assert.match(rejected(medicine({ amount: 1.000000005 })), /decimals/);
    const kept = parseProposedEntry(medicine({ amount: 0.29 }), NOW);
    assert.ok(kept.ok && kept.entry.kind === "medicine" && kept.entry.amount === 0.29);
    assert.ok(parseProposedEntry(medicine({ amount: 0.1 }), NOW).ok);
    assert.ok(parseProposedEntry(medicine({ amount: 1.01 }), NOW).ok);
    assert.ok(parseProposedEntry(medicine({ amount: 2.5 }), NOW).ok);
    rejected(medicine({ unit: "mg" }));
    rejected(medicine({ unit: undefined }));
  });

  test("a diaper needs wet, dirty or both", () => {
    for (const condition of ["wet", "dirty", "both"]) {
      assert.ok(parseProposedEntry(diaper({ condition }), NOW).ok);
    }
    rejected(diaper({ condition: undefined }));
    rejected(diaper({ condition: "damp" }));
  });

  test("a health note needs a title", () => {
    const health = { id: "h1", kind: "health", at: "2026-10-24T13:00:00Z", title: "Febre" };
    assert.ok(parseProposedEntry(health, NOW).ok);
    rejected({ ...health, title: "" });
    rejected({ ...health, title: undefined });
  });
});

describe("custom", () => {
  test("an instant and a timer, with their type id", () => {
    const instant = { id: "c1", kind: "custom", mode: "instant", typeId: "t1", at: "2026-10-24T13:00:00Z" };
    assert.ok(parseProposedEntry(instant, NOW).ok);
    const timer = { id: "c2", kind: "custom", mode: "timer", typeId: "t1", startedAt: "2026-10-24T13:00:00Z" };
    assert.ok(parseProposedEntry(timer, NOW).ok);
    rejected({ ...instant, typeId: "" });
    rejected({ ...instant, mode: undefined });
    rejected({ ...timer, endedAt: "2026-10-24T12:00:00Z" });
  });
});

describe("the POST body", () => {
  const post = (items: unknown) => parsePostBody(JSON.stringify({ items }), NOW);
  const item = (id: string) => ({ id, entry: diaper({ id }) });

  test("one to twenty items, each with an id that equals its entry's", () => {
    const ok = post([item("a"), { ...item("b"), heard: "mudou a fralda" }]);
    assert.ok(ok.ok && ok.items.length === 2 && ok.items[1].heard === "mudou a fralda");
    assert.deepEqual(post([]), { ok: false, status: 400, error: "items is empty" });
    assert.equal(post(Array.from({ length: 21 }, (_, i) => item(`i${i}`))).ok, false);
    assert.equal(post(Array.from({ length: 20 }, (_, i) => item(`i${i}`))).ok, true);
    const mismatch = post([{ id: "a", entry: diaper({ id: "b" }) }]);
    assert.equal(!mismatch.ok && mismatch.status, 400);
  });

  test("21 items is 413, a bad entry is 400, and heard over 3000 characters is 400", () => {
    const tooMany = post(Array.from({ length: 21 }, (_, i) => item(`i${i}`)));
    assert.equal(!tooMany.ok && tooMany.status, 413);
    const bad = post([{ id: "a", entry: diaper({ id: "a", condition: "x" }) }]);
    assert.equal(!bad.ok && bad.status, 400);
    const heard = post([{ ...item("a"), heard: "x".repeat(3001) }]);
    assert.equal(!heard.ok && heard.status, 400);
    assert.equal(post([{ ...item("a"), heard: "x".repeat(3000) }]).ok, true);
  });

  test("U+0000 and an unpaired surrogate are 400 in any text, because Postgres cannot store them", () => {
    const bad = ["a\u0000b", "cut \ud83d", "\ude34 first", "ok \ud83d\ude34 and \ud83d"];
    for (const text of bad) {
      for (const field of ["heard", "note", "id"] as const) {
        const entry = field === "note" ? diaper({ id: "a", note: text }) : diaper({ id: "a" });
        const raw = field === "id" ? { id: `a${text}`, entry } : { ...item("a"), entry, ...(field === "heard" ? { heard: text } : {}) };
        const result = post([raw]);
        assert.equal(!result.ok && result.status, 400, `${field}: ${JSON.stringify(text)}`);
      }
    }
    // The same characters as raw escapes in the JSON text, which is how a bot sends them.
    const escaped = parsePostBody('{"items":[{"id":"a","entry":{"id":"a","kind":"diaper","at":"2026-10-24T13:30:00Z","condition":"wet"},"heard":"x\\ud800y"}]}', NOW);
    assert.equal(!escaped.ok && escaped.status, 400);
    const keyed = parsePostBody('{"items":[{"id":"a","entry":{"id":"a","kind":"diaper","at":"2026-10-24T13:30:00Z","condition":"wet"},"a\\u0000":1}]}', NOW);
    assert.equal(!keyed.ok && keyed.status, 400);
  });

  test("a whole emoji, an accent and a quote are fine", () => {
    const heard = 'mudou a fralda 😴 "molhada" ç';
    const ok = post([{ ...item("a"), heard }]);
    assert.ok(ok.ok && ok.items[0].heard === heard);
    assert.ok(post([{ id: "é-😴", entry: diaper({ id: "é-😴" }) }]).ok);
  });

  test("not JSON, or not an object with items, is 400", () => {
    assert.equal(parsePostBody("{", NOW).ok, false);
    assert.equal(parsePostBody("[]", NOW).ok, false);
    assert.equal(parsePostBody(JSON.stringify({ items: "x" }), NOW).ok, false);
  });
});
