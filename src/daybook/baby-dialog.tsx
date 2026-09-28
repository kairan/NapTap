"use client";

import { useEffect, useState, type FormEvent } from "react";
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
import { useDaybook } from "./store.tsx";

export function BabyDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const [name, setName] = useState(store.baby.name);
  const [birthDate, setBirthDate] = useState(store.baby.birthDate ?? "");

  useEffect(() => {
    if (!open) return;
    setName(store.baby.name);
    setBirthDate(store.baby.birthDate ?? "");
  }, [open, store.baby.name, store.baby.birthDate]);

  function save(event: FormEvent) {
    event.preventDefault();
    const requestedBirthDate = birthDate || null;
    const today = startOfDay(new Date(now));
    let storedBirthDate = store.baby.birthDate;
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
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="daybook sm:max-w-md">
        {open ? (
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
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
