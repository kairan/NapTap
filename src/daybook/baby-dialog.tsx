"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startOfDay } from "../lib/time.ts";
import { t } from "./i18n.ts";
import { saveBaby } from "./log.ts";
import type { BabyProfile, Locale } from "./types.ts";
import { useDaybook } from "./store.tsx";

export function BabyDialogForm({
  baby,
  locale,
  now,
  onClose,
}: {
  baby: BabyProfile;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const [name, setName] = useState(baby.name);
  const [birthDate, setBirthDate] = useState(baby.birthDate ?? "");

  function save(event: FormEvent) {
    event.preventDefault();
    const requestedBirthDate = birthDate || null;
    const today = startOfDay(new Date(now));
    let storedBirthDate = baby.birthDate;
    const saved = commit((state) => {
      const next = saveBaby(state, { name, birthDate: requestedBirthDate }, today);
      storedBirthDate = next.baby.birthDate;
      return next;
    });
    if (!saved) return;
    if (birthDate && birthDate !== (storedBirthDate ?? "")) {
      setBirthDate(storedBirthDate ?? "");
      return;
    }
    onClose();
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={save}>
      <Input
        value={name}
        maxLength={80}
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor="daybook-baby-birth">{t(locale, "age.setBirthDate")}</Label>
        <Input
          id="daybook-baby-birth"
          type="date"
          value={birthDate}
          onChange={(event) => setBirthDate(event.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type="submit">{t(locale, "timer.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function BabyDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { store, now } = useDaybook();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="daybook sm:max-w-md">
        {open ? (
          <BabyDialogForm
            baby={store.baby}
            locale={store.locale}
            now={now}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
