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
  asSide,
  asSleepKind,
  asUnit,
  buildEdited,
  entryConflict,
  entryTitle,
  formFromEntry,
} from "@/lib/entries";
import type { EditForm, Entry } from "@/lib/types";

export function EditDialog({
  entry,
  onClose,
  onRemove,
}: {
  entry: Entry | null;
  onClose: () => void;
  onRemove: (entry: Entry) => void;
}) {
  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[min(42rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-md">
        {entry ? (
          <EditForm key={entry.id} entry={entry} onClose={onClose} onRemove={onRemove} />
        ) : (
          <DialogHeader>
            <DialogTitle>Edit entry</DialogTitle>
            <DialogDescription>Fix the time or the details.</DialogDescription>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  entry,
  onClose,
  onRemove,
}: {
  entry: Entry;
  onClose: () => void;
  onRemove: (entry: Entry) => void;
}) {
  const { entries, updateEntry } = useTracker();
  const [form, setForm] = useState<EditForm>(() => formFromEntry(entry));
  const [error, setError] = useState<string | null>(null);
  const startedId = useId();
  const endedId = useId();
  const typeId = useId();
  const amountId = useId();
  const whenId = useId();
  const noteId = useId();

  function patch(partial: Partial<EditForm>) {
    setForm((current) => (current ? { ...current, ...partial } : current));
    setError(null);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const built = buildEdited(entry, form);
    if ("error" in built) {
      setError(built.error);
      return;
    }
    const conflict = entryConflict(entries, built.next);
    if (conflict) {
      setError(conflict);
      return;
    }
    updateEntry(built.next);
    onClose();
  }

  return (
        <form className="flex flex-col gap-4" onSubmit={save}>
          <DialogHeader className="pr-8">
            <DialogTitle>{entry ? `Edit ${entryTitle(entry)}` : "Edit entry"}</DialogTitle>
            <DialogDescription>
              Fix the time or the details. This only changes the log on this phone.
            </DialogDescription>
          </DialogHeader>
          {entry.kind === "sleep" || entry.kind === "breast" || entry.kind === "bottle" ? (
            <FieldGroup>
              {entry.kind === "sleep" ? (
                <ChoiceGroup
                  label="Nap or night"
                  value={form.sleepKind}
                  options={[
                    { value: "nap", label: "Nap" },
                    { value: "night", label: "Night" },
                  ]}
                  onChange={(value) => patch({ sleepKind: asSleepKind(value) })}
                />
              ) : null}
              {entry.kind === "breast" ? (
                <ChoiceGroup
                  label="Side"
                  value={form.side}
                  options={[
                    { value: "left", label: "Left" },
                    { value: "right", label: "Right" },
                    { value: "both", label: "Both" },
                  ]}
                  onChange={(value) => patch({ side: asSide(value) })}
                />
              ) : null}
              {entry.kind === "bottle" ? (
                <>
                  <Field>
                    <FieldLabel htmlFor={typeId}>What was in it</FieldLabel>
                    <Input
                      id={typeId}
                      value={form.feedType}
                      maxLength={80}
                      className="h-11"
                      autoComplete="off"
                      onChange={(event) => patch({ feedType: event.target.value })}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={amountId}>Amount</FieldLabel>
                    <Input
                      id={amountId}
                      inputMode="decimal"
                      autoComplete="off"
                      value={form.amount}
                      className="h-11"
                      onChange={(event) => patch({ amount: event.target.value })}
                    />
                    <FieldDescription>Leave blank if you didn’t measure.</FieldDescription>
                  </Field>
                  <ChoiceGroup
                    label="Unit"
                    value={form.unit}
                    options={[
                      { value: "ml", label: "ml" },
                      { value: "oz", label: "oz" },
                      { value: "other", label: "Other" },
                    ]}
                    onChange={(value) => patch({ unit: asUnit(value) })}
                  />
                </>
              ) : null}
              <Field>
                <FieldLabel htmlFor={startedId}>Started</FieldLabel>
                <Input
                  id={startedId}
                  type="datetime-local"
                  value={form.startedLocal}
                  className="h-11"
                  onChange={(event) => patch({ startedLocal: event.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={endedId}>Ended</FieldLabel>
                <Input
                  id={endedId}
                  type="datetime-local"
                  value={form.endedLocal}
                  className="h-11"
                  onChange={(event) => patch({ endedLocal: event.target.value })}
                />
                <FieldDescription>Leave this blank if it’s still going.</FieldDescription>
              </Field>
              <NoteField id={noteId} value={form.note} onChange={(note) => patch({ note })} />
            </FieldGroup>
          ) : null}
          {entry.kind === "solid" ? (
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={typeId}>What was it</FieldLabel>
                <Input
                  id={typeId}
                  value={form.feedType}
                  maxLength={80}
                  className="h-11"
                  autoComplete="off"
                  onChange={(event) => patch({ feedType: event.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={amountId}>Amount</FieldLabel>
                <Input
                  id={amountId}
                  inputMode="decimal"
                  autoComplete="off"
                  value={form.amount}
                  className="h-11"
                  onChange={(event) => patch({ amount: event.target.value })}
                />
                <FieldDescription>Leave blank if you didn’t measure.</FieldDescription>
              </Field>
              <ChoiceGroup
                label="Unit"
                value={form.unit}
                options={[
                  { value: "ml", label: "ml" },
                  { value: "oz", label: "oz" },
                  { value: "other", label: "Other" },
                ]}
                onChange={(value) => patch({ unit: asUnit(value) })}
              />
              <Field>
                <FieldLabel htmlFor={whenId}>When</FieldLabel>
                <Input
                  id={whenId}
                  type="datetime-local"
                  value={form.whenLocal}
                  className="h-11"
                  onChange={(event) => patch({ whenLocal: event.target.value })}
                />
              </Field>
              <NoteField id={noteId} value={form.note} onChange={(note) => patch({ note })} />
            </FieldGroup>
          ) : null}
          {error ? <FieldError>{error}</FieldError> : null}
          <DialogFooter className="flex-col sm:flex-row">
            <Button
              type="button"
              variant="ghost"
              size="xl"
              className="w-full sm:mr-auto sm:w-auto"
              onClick={() => onRemove(entry)}
            >
              Remove
            </Button>
            <Button type="button" variant="outline" size="xl" className="w-full sm:w-auto" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="xl" className="w-full sm:w-auto">
              Save
            </Button>
          </DialogFooter>
        </form>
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
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}
