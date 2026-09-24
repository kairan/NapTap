"use client";

import { useId, useState, type FormEvent } from "react";
import { ChoiceGroup } from "@/components/choice-group";
import { useTracker } from "@/components/tracker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  activeBreast,
  asSide,
  asUnit,
  cleanNote,
  entryConflict,
  newId,
  parseAmount,
} from "@/lib/entries";
import { formatClock, fromDatetimeLocal, toDatetimeLocal } from "@/lib/time";
import type { AmountUnit, BreastEntry, BreastSide } from "@/lib/types";

type FeedKind = "breast" | "bottle" | "solid";
type BottlePreset = "breast-milk" | "formula" | "other";
type FeedMode = "timer" | "minutes";

export function FeedDialog({
  kind,
  onClose,
}: {
  kind: FeedKind | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={kind !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[min(42rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-md">
        {kind ? (
          <FeedForm key={kind} kind={kind} onClose={onClose} />
        ) : (
          <DialogHeader>
            <DialogTitle>Feed</DialogTitle>
            <DialogDescription>Log a breastfeed, bottle, or solid meal.</DialogDescription>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FeedForm({ kind, onClose }: { kind: FeedKind; onClose: () => void }) {
  const sideNoteId = useId();
  const minutesId = useId();
  const whenId = useId();
  const customId = useId();
  const solidId = useId();
  const amountId = useId();
  const noteId = useId();
  const { now, entries, addEntry, updateEntry } = useTracker();
  const active = kind === "breast" ? activeBreast(entries) : null;

  const [mode, setMode] = useState<FeedMode>("timer");
  const [draftSide, setDraftSide] = useState<BreastSide>("left");
  const [minutes, setMinutes] = useState("");
  const [whenLocal, setWhenLocal] = useState(() => toDatetimeLocal(new Date()));
  const [preset, setPreset] = useState<BottlePreset>("breast-milk");
  const [customType, setCustomType] = useState("");
  const [solidType, setSolidType] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<AmountUnit>("ml");
  const [draftNote, setDraftNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const side = active?.side ?? draftSide;
  const note = active?.note ?? draftNote;

  function setSide(next: BreastSide) {
    if (active) updateEntry({ ...active, side: next });
    else setDraftSide(next);
  }

  function setNote(next: string) {
    if (active) updateEntry({ ...active, note: next });
    else setDraftNote(next);
  }

  function startTimer() {
    const entry: BreastEntry = {
      id: newId(),
      kind: "breast",
      side: draftSide,
      startedAt: new Date().toISOString(),
      endedAt: null,
      note: cleanNote(draftNote),
    };
    const conflict = entryConflict(entries, entry);
    if (conflict) {
      setError(conflict);
      return;
    }
    addEntry(entry);
    onClose();
  }

  function endTimer() {
    if (!active) return;
    updateEntry({ ...active, endedAt: new Date().toISOString() });
    onClose();
  }

  function logMinutes() {
    const length = Number(minutes);
    if (!Number.isInteger(length) || length < 1 || length > 300) {
      setError("Enter a whole number of minutes, from 1 to 300.");
      return;
    }
    const when = fromDatetimeLocal(whenLocal);
    if (!when) {
      setError("Add the time this feed happened.");
      return;
    }
    const entry: BreastEntry = {
      id: newId(),
      kind: "breast",
      side: draftSide,
      startedAt: new Date(when.getTime() - length * 60_000).toISOString(),
      endedAt: when.toISOString(),
      note: cleanNote(draftNote),
    };
    const conflict = entryConflict(entries, entry);
    if (conflict) {
      setError(conflict);
      return;
    }
    addEntry(entry);
    onClose();
  }

  function saveBottle() {
    const feedType =
      preset === "breast-milk"
        ? "Breast milk"
        : preset === "formula"
          ? "Formula"
          : customType.trim().slice(0, 80);
    if (!feedType) {
      setError("Add what was in the bottle.");
      return;
    }
    const parsed = parseAmount(amount);
    if (parsed === null) {
      setError("Add an amount greater than zero.");
      return;
    }
    const when = fromDatetimeLocal(whenLocal);
    if (!when) {
      setError("Add the time this feed happened.");
      return;
    }
    const entry = {
      id: newId(),
      kind: "bottle" as const,
      feedType,
      amount: parsed,
      unit,
      at: when.toISOString(),
      note: cleanNote(draftNote),
    };
    const conflict = entryConflict(entries, entry);
    if (conflict) {
      setError(conflict);
      return;
    }
    addEntry(entry);
    onClose();
  }

  function saveSolid() {
    const feedType = solidType.trim().slice(0, 80);
    if (!feedType) {
      setError("Add what baby ate.");
      return;
    }
    let parsed: number | null = null;
    if (amount.trim()) {
      parsed = parseAmount(amount);
      if (parsed === null) {
        setError("Use a number greater than zero, or leave the amount blank.");
        return;
      }
    }
    const when = fromDatetimeLocal(whenLocal);
    if (!when) {
      setError("Add the time this feed happened.");
      return;
    }
    const entry = {
      id: newId(),
      kind: "solid" as const,
      feedType,
      amount: parsed,
      unit,
      at: when.toISOString(),
      note: cleanNote(draftNote),
    };
    const conflict = entryConflict(entries, entry);
    if (conflict) {
      setError(conflict);
      return;
    }
    addEntry(entry);
    onClose();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (kind === "breast" && active) {
      endTimer();
      return;
    }
    if (kind === "breast" && mode === "timer") {
      startTimer();
      return;
    }
    if (kind === "breast") {
      logMinutes();
      return;
    }
    if (kind === "bottle") {
      saveBottle();
      return;
    }
    if (kind === "solid") saveSolid();
  }

  const title =
    kind === "breast" ? "Breastfeed" : kind === "bottle" ? "Bottle" : kind === "solid" ? "Solid meal" : "Feed";
  const description = active
    ? "Timer’s running. End it when baby unlatches."
    : kind === "breast"
      ? "Start a timer, or write down how long it was."
      : kind === "bottle"
        ? "Formula, breast milk, or whatever was in the bottle."
        : "A puree, a puff, a few bites from your plate.";
  const actionLabel = active ? "End feed" : kind === "breast" && mode === "timer" ? "Start timer" : "Save feed";
  const running = active ? Math.max(0, now - Date.parse(active.startedAt)) : 0;

  return (
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <DialogHeader className="pr-8">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {kind === "breast" ? (
            <FieldGroup>
              {active ? (
                <p className="text-4xl font-medium tracking-tight tabular-nums" aria-hidden="true">
                  {formatClock(running)}
                </p>
              ) : null}
              <ChoiceGroup
                label="Side"
                value={side}
                options={[
                  { value: "left", label: "Left" },
                  { value: "right", label: "Right" },
                  { value: "both", label: "Both" },
                ]}
                onChange={(value) => setSide(asSide(value))}
              />
              {active ? null : (
                <ChoiceGroup
                  label="How to time it"
                  value={mode}
                  options={[
                    { value: "timer", label: "Timer" },
                    { value: "minutes", label: "Enter minutes" },
                  ]}
                  onChange={(value) => {
                    setMode(value === "minutes" ? "minutes" : "timer");
                    setError(null);
                  }}
                />
              )}
              {!active && mode === "minutes" ? (
                <>
                  <Field data-invalid={error ? true : undefined}>
                    <FieldLabel htmlFor={minutesId}>Minutes</FieldLabel>
                    <Input
                      id={minutesId}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="12"
                      value={minutes}
                      aria-invalid={error ? true : undefined}
                      className="h-11"
                      onChange={(event) => setMinutes(event.target.value)}
                    />
                  </Field>
                  <WhenField id={whenId} value={whenLocal} onChange={setWhenLocal} />
                </>
              ) : null}
              <NoteField id={active ? sideNoteId : noteId} value={note} onChange={setNote} />
            </FieldGroup>
          ) : null}
          {kind === "bottle" ? (
            <FieldGroup>
              <ChoiceGroup
                label="What’s in it"
                value={preset}
                options={[
                  { value: "breast-milk", label: "Breast milk" },
                  { value: "formula", label: "Formula" },
                  { value: "other", label: "Other" },
                ]}
                onChange={(value) => {
                  setPreset(value === "formula" || value === "other" ? value : "breast-milk");
                  setError(null);
                }}
              />
              {preset === "other" ? (
                <Field>
                  <FieldLabel htmlFor={customId}>Label</FieldLabel>
                  <Input
                    id={customId}
                    value={customType}
                    maxLength={80}
                    placeholder="Water, goat milk"
                    autoComplete="off"
                    className="h-11"
                    onChange={(event) => setCustomType(event.target.value)}
                  />
                </Field>
              ) : null}
              <AmountFields
                amountId={amountId}
                amount={amount}
                unit={unit}
                onAmount={setAmount}
                onUnit={setUnit}
                required
              />
              <WhenField id={whenId} value={whenLocal} onChange={setWhenLocal} />
              <NoteField id={noteId} value={draftNote} onChange={setDraftNote} />
            </FieldGroup>
          ) : null}
          {kind === "solid" ? (
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={solidId}>What was it</FieldLabel>
                <Input
                  id={solidId}
                  value={solidType}
                  maxLength={80}
                  placeholder="Banana, oatmeal, rice puffs"
                  autoComplete="off"
                  className="h-11"
                  onChange={(event) => setSolidType(event.target.value)}
                />
              </Field>
              <AmountFields
                amountId={amountId}
                amount={amount}
                unit={unit}
                onAmount={setAmount}
                onUnit={setUnit}
              />
              <WhenField id={whenId} value={whenLocal} onChange={setWhenLocal} />
              <NoteField id={noteId} value={draftNote} onChange={setDraftNote} />
            </FieldGroup>
          ) : null}
          {error ? <FieldError>{error}</FieldError> : null}
          <DialogFooter className="flex-col sm:flex-row">
            <Button type="button" variant="outline" size="xl" className="w-full sm:w-auto" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="xl" className="w-full sm:w-auto">
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
  );
}

function WhenField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>When</FieldLabel>
      <Input
        id={id}
        type="datetime-local"
        value={value}
        className="h-11"
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldDescription>Defaults to right now.</FieldDescription>
    </Field>
  );
}

function NoteField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Note</FieldLabel>
      <Textarea
        id={id}
        value={value}
        maxLength={500}
        placeholder="Optional"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function AmountFields({
  amountId,
  amount,
  unit,
  onAmount,
  onUnit,
  required = false,
}: {
  amountId: string;
  amount: string;
  unit: AmountUnit;
  onAmount: (value: string) => void;
  onUnit: (unit: AmountUnit) => void;
  required?: boolean;
}) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor={amountId}>Amount</FieldLabel>
        <Input
          id={amountId}
          inputMode="decimal"
          autoComplete="off"
          placeholder={unit === "oz" ? "4" : "120"}
          value={amount}
          className="h-11"
          onChange={(event) => onAmount(event.target.value)}
        />
        {required ? null : (
          <FieldDescription>Leave blank if you didn’t measure.</FieldDescription>
        )}
      </Field>
      <ChoiceGroup
        label="Unit"
        value={unit}
        options={[
          { value: "ml", label: "ml" },
          { value: "oz", label: "oz" },
          { value: "other", label: "Other" },
        ]}
        onChange={(value) => onUnit(asUnit(value))}
      />
    </>
  );
}
