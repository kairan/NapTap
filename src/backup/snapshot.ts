import { parseLog } from "@/naptap/storage/storage.ts";
import type { RoutineAdjustment } from "@/naptap/domain/routine.ts";
import type { LogEntry, LogState, EventType } from "@/naptap/domain/types.ts";

// What a backup holds: the event types, the entries and the parent's sleep routine figures
// (ADR 0010). Locale and sky theme are settings of a device and stay out (ADR 0001, section 3);
// so do the baby's name and birth date (ADR 0008).
export type Snapshot = {
  eventTypes: EventType[];
  entries: LogEntry[];
  routine: RoutineAdjustment[];
};

export type SnapshotSummary = {
  entryCount: number;
  /** ISO time of the newest entry, or null when there are none. */
  latestEntryAt: string | null;
  /** Ages of the sleep routine the parent changed, so the choice screen shows what a side would lose. */
  adjustedAges: number;
};

export function snapshotOf(state: LogState): Snapshot {
  return { eventTypes: state.eventTypes, entries: state.entries, routine: state.routine };
}

/**
 * The exact text that is hashed, uploaded and stored. The field order is fixed. `routine` is
 * written only when the parent changed a figure, so a log without changes hashes as it did before
 * the routine existed, and its cloud copy is not uploaded again for nothing.
 */
export function snapshotJson(snapshot: Snapshot): string {
  return JSON.stringify({
    version: 1,
    eventTypes: snapshot.eventTypes,
    entries: snapshot.entries,
    ...(snapshot.routine.length > 0 ? { routine: snapshot.routine } : {}),
  });
}

/**
 * The hash of the log as the backup would hold it. It goes through the parser first, so a
 * log in memory and the same log read back from storage hash alike: the parser fixes the
 * key order (a resumed sleep gets `pausedMs` after `note` in memory) and drops what it
 * would drop on a reload.
 */
export function hashState(state: LogState): string {
  const text = snapshotJson(snapshotOf(state));
  const canonical = parseLog(JSON.parse(text));
  return sha256Hex(canonical ? snapshotJson(snapshotOf(canonical)) : text);
}

export function summarizeSnapshot(snapshot: Snapshot): SnapshotSummary {
  let latest: string | null = null;
  for (const entry of snapshot.entries) {
    const at = "at" in entry ? entry.at : entry.startedAt;
    if (latest === null || Date.parse(at) > Date.parse(latest)) latest = at;
  }
  return {
    entryCount: snapshot.entries.length,
    latestEntryAt: latest,
    adjustedAges: snapshot.routine.length,
  };
}

// SHA-256 in plain code, so it works in the browser on http (crypto.subtle needs
// https), in Node and in tests, and stays synchronous.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((bytes.length * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (bytes.length * 8) >>> 0);
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + ch + K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += hh;
  }
  return Array.from(h, (word) => word.toString(16).padStart(8, "0")).join("");
}
