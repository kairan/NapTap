"use client";

import { ArrowLeft, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import { t } from "./i18n.ts";
import { createInstant } from "./log.ts";
import type { DiaperCondition, DoseUnit } from "./types.ts";
import { useDaybook } from "./store.tsx";

type InstantKind = "medicine" | "diaper" | "health";

const DIAPER_CHOICES: DiaperCondition[] = ["wet", "dirty", "both"];

const DIAPER_KEYS: Record<DiaperCondition, "diaper.wet" | "diaper.dirty" | "diaper.both"> = {
  wet: "diaper.wet",
  dirty: "diaper.dirty",
  both: "diaper.both",
};

export function InstantScreen({
  kind,
  onClose,
}: {
  kind: InstantKind;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<DoseUnit>("drops");
  const [title, setTitle] = useState("");
  const [condition, setCondition] = useState<DiaperCondition | undefined>();
  const [atLocal, setAtLocal] = useState(() => toDatetimeLocal(new Date(now)));
  const [note, setNote] = useState("");

  function save(event: FormEvent) {
    event.preventDefault();
    const atDate = fromDatetimeLocal(atLocal);
    const at = atDate ? atDate.toISOString() : new Date(now).toISOString();
    const nowDate = new Date(now);
    let draft;
    if (kind === "medicine") {
      draft = {
        kind: "medicine" as const,
        name,
        amount: Number(amount),
        unit,
        at,
        note,
      };
    } else if (kind === "diaper") {
      draft = {
        kind: "diaper" as const,
        condition,
        at,
        note,
      };
    } else {
      draft = {
        kind: "health" as const,
        title,
        at,
        note,
      };
    }
    const saved = commit((state) => createInstant(state, draft, nowDate));
    if (!saved) return;
    onClose();
  }

  return (
    <div className="daybook flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <ArrowLeft />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <Trash2 />
        </Button>
      </header>
      <form className="flex flex-1 flex-col gap-4 p-4" onSubmit={save}>
        {kind === "medicine" ? (
          <>
            <Input
              value={name}
              maxLength={80}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
            <div className="flex gap-2">
              <Input
                type="number"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
              <Button
                type="button"
                variant={unit === "drops" ? "default" : "outline"}
                onClick={() => setUnit("drops")}
              >
                {t(locale, "unit.drops")}
              </Button>
              <Button
                type="button"
                variant={unit === "ml" ? "default" : "outline"}
                onClick={() => setUnit("ml")}
              >
                {t(locale, "unit.ml")}
              </Button>
            </div>
          </>
        ) : null}
        {kind === "diaper" ? (
          <div className="flex flex-wrap gap-2">
            {DIAPER_CHOICES.map((choice) => (
              <Button
                key={choice}
                type="button"
                variant={condition === choice ? "default" : "outline"}
                onClick={() => setCondition(choice)}
              >
                {t(locale, DIAPER_KEYS[choice])}
              </Button>
            ))}
          </div>
        ) : null}
        {kind === "health" ? (
          <Input
            value={title}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => setTitle(event.target.value)}
          />
        ) : null}
        <Input
          type="datetime-local"
          value={atLocal}
          onChange={(event) => setAtLocal(event.target.value)}
        />
        <Textarea value={note} onChange={(event) => setNote(event.target.value)} />
        <Button type="submit">{t(locale, "timer.save")}</Button>
      </form>
    </div>
  );
}
