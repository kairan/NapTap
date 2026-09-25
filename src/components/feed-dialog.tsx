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
import { asUnit, cleanNote, entryConflict, newId, parseAmount } from "@/lib/entries";
import { fromDatetimeLocal, toDatetimeLocal } from "@/lib/time";
import type { AmountUnit } from "@/lib/types";

export function FeedDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[min(42rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-md">
        {open ? (
          <SolidForm key="solid" onClose={onClose} />
        ) : (
          <DialogHeader>
            <DialogTitle>Solid meal</DialogTitle>
            <DialogDescription>A puree, a puff, a few bites from your plate.</DialogDescription>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SolidForm({ onClose }: { onClose: () => void }) {
  const solidId = useId();
  const amountId = useId();
  const whenId = useId();
  const noteId = useId();
  const { entries, addEntry } = useTracker();
  const [solidType, setSolidType] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<AmountUnit>("ml");
  const [whenLocal, setWhenLocal] = useState(() => toDatetimeLocal(new Date()));
  const [draftNote, setDraftNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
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

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit}>
      <DialogHeader className="pr-8">
        <DialogTitle>Solid meal</DialogTitle>
        <DialogDescription>A puree, a puff, a few bites from your plate.</DialogDescription>
      </DialogHeader>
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
        <Field>
          <FieldLabel htmlFor={amountId}>Amount</FieldLabel>
          <Input
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            placeholder={unit === "oz" ? "4" : "120"}
            value={amount}
            className="h-11"
            onChange={(event) => setAmount(event.target.value)}
          />
          <FieldDescription>Leave blank if you didn’t measure.</FieldDescription>
        </Field>
        <ChoiceGroup
          label="Unit"
          value={unit}
          options={[
            { value: "ml", label: "ml" },
            { value: "oz", label: "oz" },
            { value: "other", label: "Other" },
          ]}
          onChange={(value) => setUnit(asUnit(value))}
        />
        <Field>
          <FieldLabel htmlFor={whenId}>When</FieldLabel>
          <Input
            id={whenId}
            type="datetime-local"
            value={whenLocal}
            className="h-11"
            onChange={(event) => setWhenLocal(event.target.value)}
          />
          <FieldDescription>Defaults to right now.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={noteId}>Note</FieldLabel>
          <Textarea
            id={noteId}
            value={draftNote}
            maxLength={500}
            placeholder="Optional"
            onChange={(event) => setDraftNote(event.target.value)}
          />
        </Field>
      </FieldGroup>
      {error ? <FieldError>{error}</FieldError> : null}
      <DialogFooter className="flex-col sm:flex-row">
        <Button type="button" variant="outline" size="xl" className="w-full sm:w-auto" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="xl" className="w-full sm:w-auto">
          Save feed
        </Button>
      </DialogFooter>
    </form>
  );
}
