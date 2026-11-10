import { useState } from "react";
import { keepStoredInstant, toDatetimeLocal } from "@/naptap/domain/time.ts";

/** Start, end and note state shared by every timer that is edited as an interval. */
export function useInterval(entry: { startedAt: string; endedAt: string | null; note: string }) {
  const initialStart = toDatetimeLocal(new Date(entry.startedAt));
  const initialEnd = entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "";
  const [note, setNote] = useState(entry.note);
  const [startedAtLocal, setStartedAtLocal] = useState(initialStart);
  const [endedAtLocal, setEndedAtLocal] = useState(initialEnd);
  return {
    note,
    setNote,
    startedAtLocal,
    setStartedAtLocal,
    endedAtLocal,
    setEndedAtLocal,
    dirty:
      note !== entry.note || startedAtLocal !== initialStart || endedAtLocal !== initialEnd,
    startedAt: keepStoredInstant(startedAtLocal, entry.startedAt),
    endedAt: entry.endedAt ? keepStoredInstant(endedAtLocal, entry.endedAt) : undefined,
  };
}
