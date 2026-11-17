"use client";

import { Dialog } from "@base-ui/react/dialog";
import { stateAfter } from "@/naptap/domain/change.ts";
import { X } from "lucide-react";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { t } from "@/naptap/i18n.ts";
import { saveBaby } from "@/naptap/domain/log/baby.ts";
import { ageParts, dayKey, formatDayStamp, startOfDay } from "@/naptap/domain/time.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { ageLineLong, parseDayKey } from "@/naptap/domain/view.ts";
import type { BabyProfile, Locale } from "@/naptap/domain/types.ts";
import { DiscardQuestion, useCloseGuard } from "@/naptap/ui/discard-question.tsx";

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
  const { commit } = useLog();
  const [name, setNameValue] = useState(baby.name);
  const [birthDate, setBirthDateValue] = useState(baby.birthDate ?? "");
  // Only what the parent typed is theirs: a field left alone keeps what another tab may have
  // saved since the sheet opened, and is not a change to ask about.
  const [nameTouched, setNameTouched] = useState(false);
  const [dateTouched, setDateTouched] = useState(false);
  // True once a save put the requested date back to the stored one; any edit clears it.
  const [snapped, setSnapped] = useState(false);
  // The last Guardar did not reach storage. The shell's notice sits under the sheet.
  const [failed, setFailed] = useState(false);

  function setName(value: string) {
    setNameTouched(true);
    setNameValue(value);
  }

  function setBirthDate(value: string) {
    setSnapped(false);
    setDateTouched(true);
    setBirthDateValue(value);
  }

  // Compared as Save would store it: the name is trimmed, and an empty date keeps the stored one
  // (saveBaby), so neither spaces nor a cleared date is a change.
  const dirty =
    (nameTouched && name.trim() !== baby.name) ||
    (dateTouched && birthDate !== "" && birthDate !== (baby.birthDate ?? ""));

  /** True when the sheet closed; false when it stays open to say why. */
  function save(event?: FormEvent): boolean {
    event?.preventDefault();
    // Clear the last attempt's notices first, so a refusal never sits under an old one.
    setFailed(false);
    setSnapped(false);
    const requestedBirthDate = birthDate || null;
    const today = startOfDay(new Date(now));
    let storedBirthDate = baby.birthDate;
    const saved = commit((state) => {
      const next = saveBaby(
        state,
        {
          name: nameTouched ? name.trim() : state.baby.name,
          birthDate: dateTouched ? requestedBirthDate : state.baby.birthDate,
        },
        today,
      );
      storedBirthDate = stateAfter(state, next).baby.birthDate;
      return next;
    });
    if (!saved.ok) {
      setFailed(true);
      return false;
    }
    if (dateTouched && birthDate && birthDate !== (storedBirthDate ?? "")) {
      // Put back to the stored date, which is not the parent's typing: the field follows the log
      // again, so another tab's date shows there and is neither asked about nor written back.
      setDateTouched(false);
      setBirthDateValue(storedBirthDate ?? "");
      setSnapped(true);
      return false;
    }
    onClose();
    return true;
  }

  // A field the parent has not typed in shows the log as it is now, so another tab's change shows
  // up there and is what an edit starts from.
  return {
    name: nameTouched ? name : baby.name,
    setName,
    birthDate: dateTouched ? birthDate : (baby.birthDate ?? ""),
    setBirthDate,
    snapped,
    failed,
    save,
    dirty,
  };
}

/**
 * The baby's details: a sheet on the page, like Registar, on the Base UI dialog so focus
 * stays inside, Escape closes it and the title names it.
 */
function BabyForm({
  baby,
  locale,
  now,
  onClose,
  closeRef,
}: {
  baby: BabyProfile;
  locale: Locale;
  now: number;
  onClose: () => void;
  closeRef: { current: (event?: Event) => void };
}) {
  const { name, setName, birthDate, setBirthDate, snapped, failed, save, dirty } = useBabyForm({
    baby,
    now,
    onClose,
  });
  const { asking, stopAsking } = useCloseGuard(dirty, onClose, closeRef);
  // What the last press on the birth date was made with: a click carries no pointer type.
  const pressedWith = useRef<string | null>(null);
  const born = birthDate ? parseDayKey(birthDate) : null;
  // The saved baby, not the draft: the line only moves once a save has gone through.
  const saved = baby.birthDate ? ageParts(baby.birthDate, new Date(now)) : null;

  return (
    <>
      <header className="naptap-baby-head">
        <div>
          {/* While the discard question shows, its own heading is the one title in view. */}
          <Dialog.Title className={asking ? "naptap-serif sr-only" : "naptap-serif"}>{t(locale, "account.baby")}</Dialog.Title>
          {saved && !asking ? (
            <Dialog.Description className="naptap-muted">
              {ageLineLong(baby, new Date(now), locale)}
            </Dialog.Description>
          ) : null}
        </div>
        <Dialog.Close className="naptap-edit-icon-btn" aria-label={t(locale, "baby.close")}>
          <X aria-hidden="true" size={20} />
        </Dialog.Close>
      </header>
      {/* noValidate: the browser would block a future date with its own bubble; the save
          puts it back and the sheet says so, the same in every browser. */}
      {asking ? (
        <DiscardQuestion
          locale={locale}
          onDiscard={() => {
            stopAsking();
            onClose();
          }}
          onSave={() => {
            // A future date or a failed save is said on the form, so the question gives way to it
            // and focus goes back there; a save that closes the sheet moves no focus.
            stopAsking(!save());
          }}
        />
      ) : null}
      <form
        className="naptap-baby-form"
        noValidate
        hidden={asking}
        onSubmit={(event) => {
          save(event);
        }}
      >
        <div className="naptap-glass naptap-edit-card">
          <div className="naptap-edit-row">
            <label className="naptap-edit-label" htmlFor="sky-baby-name">
              {t(locale, "baby.name")}
            </label>
            <input
              id="sky-baby-name"
              className="naptap-edit-input"
              value={name}
              maxLength={80}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <label className="naptap-edit-row naptap-edit-pick" htmlFor="naptap-baby-birth">
            <span className="naptap-edit-label">{t(locale, "baby.birthDate")}</span>
            <span className="naptap-edit-value">
              <span className="naptap-edit-chip">
                {born && !Number.isNaN(born.getTime())
                  ? `${formatDayStamp(born, locale)} ${born.getFullYear()}`
                  : "—"}
              </span>
            </span>
            <input
              id="naptap-baby-birth"
              type="date"
              max={dayKey(new Date(now))}
              value={birthDate}
              onChange={(event) => setBirthDate(event.target.value)}
              onPointerDown={(event) => {
                pressedWith.current = event.pointerType;
              }}
              onClick={(event) => {
                // A desktop browser only opens its calendar from the input's tiny icon, which
                // lies invisible somewhere on the row; a click anywhere on it opens the calendar.
                // A phone opens its picker on the tap itself, so a finger or pen never opens a
                // second one over it: on iOS that is the likely cause of a sheet that stopped
                // taking taps.
                // Read once: a later click with no press before it (a keyboard) is not this one.
                const pointer = pressedWith.current;
                pressedWith.current = null;
                if (pointer === "touch" || pointer === "pen") return;
                try {
                  event.currentTarget.showPicker?.();
                } catch {
                  // Not supported or not allowed here: the input itself still works.
                }
              }}
            />
          </label>
        </div>
        {snapped ? (
          <p role="alert" className="naptap-edit-problem">
            {t(locale, "baby.futureDate")}
          </p>
        ) : null}
        {failed ? (
          <p role="alert" className="naptap-edit-problem">
            {t(locale, "notice.saveFailed")}
          </p>
        ) : null}
        <button type="submit" className="naptap-button naptap-button-primary naptap-edit-save">
          {t(locale, "timer.save")}
        </button>
      </form>
    </>
  );
}

export function BabySheet({
  open,
  onClose,
  container,
}: {
  open: boolean;
  onClose: () => void;
  /** The page. The sheet renders inside it, so the sky classes and tokens apply. */
  container: RefObject<HTMLElement | null>;
}) {
  const { store, now } = useLog();
  // The X, Escape and a tap outside all come through here; the form decides whether to ask.
  const closeRef = useRef<(event?: Event) => void>(onClose);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (!next) closeRef.current(details.event);
      }}
    >
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="naptap-sheet-bg naptap-baby-bg" />
        <Dialog.Popup className="naptap-sheet naptap-baby">
          <div className="naptap-grab" />
          <BabyForm
            baby={store.baby}
            locale={store.locale}
            now={now}
            onClose={onClose}
            closeRef={closeRef}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
