"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useState, type FormEvent, type RefObject } from "react";
import { dayKey, startOfDay } from "@/lib/time.ts";
import { t } from "@/daybook/i18n.ts";
import { saveBaby } from "@/daybook/domain/log.ts";
import { ageParts, formatDayStamp } from "@/daybook/domain/time.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { ageLineLong, parseDayKey } from "@/daybook/domain/view.ts";
import type { BabyProfile, Locale } from "@/daybook/domain/types.ts";

/** The draft and the save of the baby's details. */
function useBabyForm({
  baby,
  now,
  onClose,
}: {
  baby: BabyProfile;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const [name, setName] = useState(baby.name);
  const [birthDate, setBirthDateValue] = useState(baby.birthDate ?? "");
  // True once a save put the requested date back to the stored one; any edit clears it.
  const [snapped, setSnapped] = useState(false);

  function setBirthDate(value: string) {
    setSnapped(false);
    setBirthDateValue(value);
  }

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
      setBirthDateValue(storedBirthDate ?? "");
      setSnapped(true);
      return;
    }
    onClose();
  }

  return { name, setName, birthDate, setBirthDate, snapped, save };
}

/**
 * The baby's details: a sheet on the page, like Registar, on the Base UI dialog so focus
 * stays inside, Escape closes it and the title names it.
 */
function SkyBabyForm({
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
  const { name, setName, birthDate, setBirthDate, snapped, save } = useBabyForm({
    baby,
    now,
    onClose,
  });
  const born = birthDate ? parseDayKey(birthDate) : null;
  // The saved baby, not the draft: the line only moves once a save has gone through.
  const saved = baby.birthDate ? ageParts(baby.birthDate, new Date(now)) : null;

  return (
    <>
      <header className="sky-baby-head">
        <div>
          <Dialog.Title className="sky-serif">{t(locale, "account.baby")}</Dialog.Title>
          {saved ? (
            <Dialog.Description className="sky-muted">
              {ageLineLong(baby, new Date(now), locale)}
            </Dialog.Description>
          ) : null}
        </div>
        <Dialog.Close className="sky-ed-icon-btn" aria-label={t(locale, "baby.close")}>
          <X aria-hidden="true" size={20} />
        </Dialog.Close>
      </header>
      {/* noValidate: the browser would block a future date with its own bubble; the save
          puts it back and the sheet says so, the same in every browser. */}
      <form className="sky-baby-form" noValidate onSubmit={save}>
        <div className="sky-glass sky-ed-card">
          <div className="sky-ed-row">
            <label className="sky-ed-label" htmlFor="sky-baby-name">
              {t(locale, "baby.name")}
            </label>
            <input
              id="sky-baby-name"
              className="sky-ed-input"
              value={name}
              maxLength={80}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <label className="sky-ed-row sky-ed-pick" htmlFor="daybook-baby-birth">
            <span className="sky-ed-label">{t(locale, "baby.birthDate")}</span>
            <span className="sky-ed-val">
              <span className="sky-ed-chip">
                {born && !Number.isNaN(born.getTime())
                  ? `${formatDayStamp(born, locale)} ${born.getFullYear()}`
                  : "—"}
              </span>
            </span>
            <input
              id="daybook-baby-birth"
              type="date"
              max={dayKey(new Date(now))}
              value={birthDate}
              onChange={(event) => setBirthDate(event.target.value)}
            />
          </label>
        </div>
        {snapped ? (
          <p role="alert" className="sky-ed-problem">
            {t(locale, "baby.futureDate")}
          </p>
        ) : null}
        <button type="submit" className="sky-btn sky-btn-pri sky-ed-save">
          {t(locale, "timer.save")}
        </button>
      </form>
    </>
  );
}

export function SkyBabyDialog({
  open,
  onClose,
  container,
}: {
  open: boolean;
  onClose: () => void;
  /** The Sky page. The sheet renders inside it, so the sky classes and tokens apply. */
  container: RefObject<HTMLElement | null>;
}) {
  const { store, now } = useDaybook();

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="sky-sheet-bg sky-baby-bg" />
        <Dialog.Popup className="sky-sheet sky-baby">
          <div className="sky-grab" />
          <SkyBabyForm
            baby={store.baby}
            locale={store.locale}
            now={now}
            onClose={onClose}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
