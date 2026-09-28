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
  activeSide,
  deleteEntry,
  openBreast,
  saveTimed,
  startSide,
} from "./log.ts";
import type { BreastEntry, Locale, Side } from "./types.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { useDaybook } from "./store.tsx";

function BreastSessionForm({
  breast,
  locale,
  now,
  onClose,
}: {
  breast: BreastEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(breast.note);
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    toDatetimeLocal(new Date(breast.startedAt)),
  );
  const running = activeSide(breast);

  function onSide(side: Side) {
    commit((state) => startSide(state, side, nowDate));
  }

  function trash() {
    commit((state) => deleteEntry(state, breast.id));
    onClose();
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const parsed = fromDatetimeLocal(startedAtLocal);
    const startedAt = parsed ? parsed.toISOString() : breast.startedAt;
    const saved = commit((state) =>
      saveTimed(state, breast.id, { note, startedAt }, nowDate),
    );
    if (!saved) {
      setStartedAtLocal(toDatetimeLocal(new Date(breast.startedAt)));
      return;
    }
    onClose();
  }

  function sideLabel(side: Side): string {
    if (running === side) return t(locale, "timer.stop");
    return t(locale, "timer.resume");
  }

  return (
    <>
      <header className="flex items-center justify-between border-b px-4 py-3">
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <ArrowLeft />
        </Button>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="icon">
            <Users />
          </Button>
          <Button type="button" variant="ghost" size="icon">
            <Paperclip />
          </Button>
          <Button type="button" variant="ghost" size="icon">
            <Plus />
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={trash}>
            <Trash2 />
          </Button>
        </div>
      </header>
      <form className="flex flex-1 flex-col gap-4 p-4" onSubmit={save}>
        <h1 className="text-lg font-medium">{t(locale, "breast.title")}</h1>
        <Input
          type="datetime-local"
          value={startedAtLocal}
          onChange={(event) => setStartedAtLocal(event.target.value)}
        />
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onSide("left")}>
            {sideLabel("left")}
          </Button>
          <Button type="button" variant="outline" onClick={() => onSide("right")}>
            {sideLabel("right")}
          </Button>
        </div>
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

export function BreastScreen({ onClose }: { onClose: () => void }) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const nowDate = new Date(now);
  const breast = openBreast(store);

  function startSideChoice(side: Side) {
    commit((state) => startSide(state, side, nowDate));
  }

  if (!breast) {
    return (
      <div className="daybook flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <ArrowLeft />
          </Button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4">
          <h1 className="text-lg font-medium">{t(locale, "breast.title")}</h1>
          <div className="flex w-full max-w-xs flex-col gap-3">
            <Button type="button" size="lg" onClick={() => startSideChoice("left")}>
              {t(locale, "breast.idleLeft")}
            </Button>
            <Button type="button" size="lg" onClick={() => startSideChoice("right")}>
              {t(locale, "breast.idleRight")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="daybook flex min-h-0 flex-1 flex-col">
      <BreastSessionForm
        key={breast.id}
        breast={breast}
        locale={locale}
        now={now}
        onClose={onClose}
      />
    </div>
  );
}
