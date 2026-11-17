"use client";

import { useState, type ReactNode } from "react";
import { toastText } from "@/inbox/describe.ts";
import { labelOf } from "@/inbox/record.ts";
import { t } from "@/naptap/i18n.ts";
import { ConfirmSheet } from "@/naptap/ui/confirm-sheet.tsx";
import { DiscardQuestion } from "@/naptap/ui/discard-question.tsx";
import { PickerSheet } from "@/naptap/ui/picker-sheet.tsx";
import { EVENT_COLORS, type LogEntry } from "@/naptap/domain/types.ts";
import { colorClass, colorLabel } from "@/naptap/ui/event-color.ts";
import { ComponentCard, Phone, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";

const noop = () => {};

/**
 * An open sheet, drawn in place. ConfirmSheet and PickerSheet portal to the root of the sky and
 * make the rest of the page inert while they are open, so a page of many open sheets cannot
 * render them; this is their markup, with their classes (src/naptap/ui/confirm-sheet.tsx,
 * picker-sheet.tsx; the logger's questions in src/naptap/logger/edit-frame.tsx are ConfirmSheet too). The real ones open
 * from the "Open the real one" button in each card.
 */
export function SheetMirror({
  title,
  confirmLayer = true,
  extra = "",
  children,
}: {
  /** Left out where the sheet's title steps aside for the discard question's own heading. */
  title?: string;
  /** The confirm and picker sheets sit over the tab bar. */
  confirmLayer?: boolean;
  extra?: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className={confirmLayer ? "naptap-sheet-bg naptap-confirm-bg" : "naptap-sheet-bg"} aria-hidden="true" />
      <div className={`naptap-sheet${confirmLayer ? " naptap-confirm-sheet" : ""}${extra}`} role="presentation">
        <div className="naptap-grab" />
        {title ? <h2>{title}</h2> : null}
        {children}
      </div>
    </>
  );
}

export function ConfirmActs({ first, second, danger = false, busy = false }: { first: string; second: string; danger?: boolean; busy?: boolean }) {
  // ConfirmSheet and a delete question put the safe answer first, as the primary; the discard
  // question on a logger page puts Descartar first and Guardar as the primary.
  return (
    <div className="naptap-edit-confirm-acts">
      <button type="button" className={danger ? "naptap-button naptap-button-primary" : "naptap-button"}>
        {first}
      </button>
      <button type="button" className={danger ? "naptap-button" : "naptap-button naptap-button-primary"} disabled={busy}>
        {second}
      </button>
    </div>
  );
}

function OpenReal({ children }: { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="naptap-button naptap-design-wide" onClick={() => setOpen(true)}>
        Open the real one
      </button>
      {open ? children(() => setOpen(false)) : null}
    </>
  );
}

export function ConfirmCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="confirm">
      <State label="Delete question" note="Manter is the safe, primary answer">
        <Phone size="short">
          <SheetMirror title={t(locale, "delete.title")}>
            <ConfirmActs first={t(locale, "delete.keep")} second={t(locale, "delete.remove")} danger />
          </SheetMirror>
        </Phone>
      </State>
      <State label="Busy" note="Remover is disabled while an action runs, and its label fades">
        <Phone size="short">
          <SheetMirror title={t(locale, "delete.title")}>
            <ConfirmActs first={t(locale, "delete.keep")} second={t(locale, "delete.remove")} danger busy />
          </SheetMirror>
        </Phone>
      </State>
      <State label="Write failed" note="The sheet covers the shell's notice, so it stays open and says the failure itself">
        <Phone size="medium">
          <SheetMirror title={t(locale, "delete.title")}>
            <p role="alert" className="naptap-edit-problem">
              {t(locale, "notice.saveFailedRetry")}
            </p>
            <ConfirmActs first={t(locale, "delete.keep")} second={t(locale, "delete.remove")} danger />
          </SheetMirror>
        </Phone>
      </State>
      <State label="Live" note="ConfirmSheet itself: focus moves in, Escape answers no">
        <OpenReal>
          {(close) => (
            <ConfirmSheet
              name="design"
              title={t(locale, "delete.title")}
              cancel={t(locale, "delete.keep")}
              confirm={t(locale, "delete.remove")}
              problem={null}
              onCancel={close}
              onConfirm={close}
            />
          )}
        </OpenReal>
      </State>
    </ComponentCard>
  );
}

export function DiscardCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="discard">
      <State label="On a logger page" note="A sheet over the page: Descartar, Guardar">
        <Phone size="short">
          <SheetMirror title={t(locale, "discard.title")}>
            <ConfirmActs first={t(locale, "discard.discard")} second={t(locale, "discard.save")} />
          </SheetMirror>
        </Phone>
      </State>
      <State label="Inside a sheet" note="DiscardQuestion takes the form's place">
        <Phone size="medium">
          <SheetMirror extra=" naptap-baby">
            {/* Inert: the question focuses its first button when it mounts, which would scroll
                the board to it. */}
            <div inert>
              <DiscardQuestion locale={locale} onDiscard={noop} onSave={noop} />
            </div>
          </SheetMirror>
        </Phone>
      </State>
    </ComponentCard>
  );
}

function Swatches({ count }: { count: number }) {
  const { locale } = useDesign();
  return (
    <div className="naptap-event-type-colors">
      {EVENT_COLORS.slice(0, count).map((choice, index) => (
        <button
          key={choice}
          type="button"
          className={`naptap-event-type-color${colorClass({ color: choice })}`}
          aria-label={colorLabel(locale, choice)}
          aria-pressed={index === 7}
        >
          <span className="naptap-event-type-dot" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export function PickerCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="picker">
      <State label="Open" note="A tap on a choice answers and closes">
        <Phone>
          <SheetMirror title={t(locale, "eventType.colorPick")} extra=" naptap-pick-sheet">
            <Swatches count={EVENT_COLORS.length} />
          </SheetMirror>
        </Phone>
      </State>
      <State label="Live" note="PickerSheet itself">
        <OpenReal>
          {(close) => (
            <PickerSheet name="design" title={t(locale, "eventType.colorPick")} onClose={close}>
              <Swatches count={EVENT_COLORS.length} />
            </PickerSheet>
          )}
        </OpenReal>
      </State>
    </ComponentCard>
  );
}

const ASSISTANT_FEED: LogEntry = {
  id: "design-assistant-feed",
  kind: "breast",
  startedAt: new Date(2026, 8, 28, 13, 45).toISOString(),
  endedAt: new Date(2026, 8, 28, 14, 0).toISOString(),
  note: "",
  runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 13, 45).toISOString(), endedAt: new Date(2026, 8, 28, 14, 0).toISOString() }],
};

export function NoticeCard() {
  const { locale } = useDesign();
  const toast = toastText(
    { applied: [{ id: "design-a", batchId: "design-b", entry: ASSISTANT_FEED }], skipped: [] },
    locale,
    (entry) => labelOf(entry, () => undefined),
  );
  return (
    <>
      <ComponentCard id="save-alert">
        <State label="Write failed" note="Mirrors the band in src/naptap/shell.tsx">
          <Phone size="short">
            <p className="naptap-save-alert" role="alert">
              {t(locale, "notice.saveFailed")}
            </p>
          </Phone>
        </State>
      </ComponentCard>
      <ComponentCard id="toast">
        <State label="Added, with Desfazer" note="Mirrors AssistantToast; its text from toastText()">
          <Phone size="short">
            <div className="naptap-assistant-toast" role="status">
              <span>{toast.message}</span>
              {toast.canUndo ? <button type="button">{t(locale, "assistant.undo")}</button> : null}
            </div>
          </Phone>
        </State>
      </ComponentCard>
    </>
  );
}
