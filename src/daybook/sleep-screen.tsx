"use client";

import {
  ArrowLeft,
  Paperclip,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import { t } from "./i18n.ts";
import {
  deleteEntry,
  openSleep,
  saveTimed,
  startSleep,
  stopSleep,
} from "./log.ts";
import type { Locale, SleepEntry } from "./types.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { formatDuration } from "./time.ts";
import { useDaybook } from "./store.tsx";

function SleepRunningForm({
  sleep,
  locale,
  now,
  onClose,
}: {
  sleep: SleepEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(sleep.note);
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    toDatetimeLocal(new Date(sleep.startedAt)),
  );

  const running = sleep.endedAt === null;
  const durationMs = running
    ? now - Date.parse(sleep.startedAt)
    : Date.parse(sleep.endedAt!) - Date.parse(sleep.startedAt);

  function stop() {
    commit((state) => stopSleep(state, sleep.id, nowDate));
  }

  function trash() {
    commit((state) => deleteEntry(state, sleep.id));
    onClose();
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const parsed = fromDatetimeLocal(startedAtLocal);
    const startedAt = parsed ? parsed.toISOString() : sleep.startedAt;
    const saved = commit((state) =>
      saveTimed(state, sleep.id, { note, startedAt }, nowDate),
    );
    if (!saved) {
      setStartedAtLocal(toDatetimeLocal(new Date(sleep.startedAt)));
      return;
    }
    onClose();
  }

  return (
    <>
      <header className="flex items-center justify-between border-b px-4 py-3">
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <ArrowLeft />
        </Button>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="icon" data-inert="true">
            <Users />
          </Button>
          <Button type="button" variant="ghost" size="icon" data-inert="true">
            <Paperclip />
          </Button>
          <Button type="button" variant="ghost" size="icon" data-inert="true">
            <Plus />
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={trash}>
            <Trash2 />
          </Button>
        </div>
      </header>
      <form className="flex flex-1 flex-col gap-4 p-4" onSubmit={save}>
        <h1 className="text-lg font-medium">
          {running ? t(locale, "timer.inProgressEllipsis") : t(locale, "sleep.title")}
        </h1>
        <p className="text-2xl font-semibold tabular-nums">
          {formatDuration(durationMs, locale)}
        </p>
        <Input
          type="datetime-local"
          value={startedAtLocal}
          onChange={(event) => setStartedAtLocal(event.target.value)}
        />
        {running ? (
          <Button type="button" variant="outline" onClick={stop}>
            {t(locale, "timer.stop")}
          </Button>
        ) : null}
        <Textarea
          value={note}
          maxLength={NOTE_MAX_LENGTH}
          onChange={(event) => setNote(event.target.value.slice(0, NOTE_MAX_LENGTH))}
        />
        <p className="text-right text-xs text-muted-foreground">
          {noteCounterLabel(note.length)}
        </p>
        <Button type="submit">{t(locale, "timer.save")}</Button>
      </form>
    </>
  );
}

export function SleepScreen({ onClose }: { onClose: () => void }) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const sleep = openSleep(store);

  function start() {
    commit((state) => startSleep(state, nowDate));
  }

  if (!sleep) {
    return (
      <div className="daybook flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <ArrowLeft />
          </Button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4">
          <h1 className="text-lg font-medium">{t(locale, "sleep.title")}</h1>
          <Button type="button" size="lg" onClick={start}>
            {t(locale, "timer.start")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="daybook flex min-h-0 flex-1 flex-col">
      <SleepRunningForm
        key={`${sleep.id}-${sleep.endedAt ?? "open"}`}
        sleep={sleep}
        locale={locale}
        now={now}
        onClose={onClose}
      />
    </div>
  );
}
