"use client";

import { useId, useState, type FormEvent } from "react";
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { isBirthDate } from "@/lib/time";

export function BabyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        {open ? (
          <BabyForm onClose={onClose} />
        ) : (
          <DialogHeader>
            <DialogTitle>Your baby</DialogTitle>
            <DialogDescription>A name and a birthday are optional.</DialogDescription>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  );
}

function BabyForm({ onClose }: { onClose: () => void }) {
  const nameId = useId();
  const birthId = useId();
  const { baby, updateBaby } = useTracker();
  const [name, setName] = useState(baby.name);
  const [birthDate, setBirthDate] = useState(baby.birthDate ?? "");
  const [error, setError] = useState<string | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    if (birthDate && !isBirthDate(birthDate)) {
      setError("That birthday doesn’t look right.");
      return;
    }
    updateBaby({ name, birthDate: birthDate || null });
    onClose();
  }

  return (
        <form className="flex flex-col gap-4" onSubmit={save}>
          <DialogHeader className="pr-8">
            <DialogTitle>Your baby</DialogTitle>
            <DialogDescription>
              A name and a birthday are optional. They stay on this phone with the log.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={nameId}>Name</FieldLabel>
              <Input
                id={nameId}
                value={name}
                maxLength={40}
                placeholder="Sam"
                autoComplete="off"
                className="h-11"
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor={birthId}>Birthday</FieldLabel>
              <Input
                id={birthId}
                type="date"
                value={birthDate}
                aria-invalid={error ? true : undefined}
                className="h-11"
                onChange={(event) => {
                  setBirthDate(event.target.value);
                  setError(null);
                }}
              />
              {error ? <FieldError>{error}</FieldError> : null}
            </Field>
          </FieldGroup>
          {birthDate ? (
            <Button
              type="button"
              variant="ghost"
              size="xl"
              className="w-full"
              onClick={() => {
                setBirthDate("");
                setError(null);
              }}
            >
              Clear birthday
            </Button>
          ) : null}
          <DialogFooter className="flex-col sm:flex-row">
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
