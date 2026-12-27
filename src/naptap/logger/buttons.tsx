"use client";

import { LogButton } from "@/motion/log-button.tsx";

/**
 * Takes a stopped timer back to running, from its edit page. Secondary: on a finished entry
 * Guardar is the page's one primary.
 */
export function ResumeButton({
  label,
  onClick,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <LogButton
      className="naptap-button naptap-edit-stop"
      glyph="start"
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </LogButton>
  );
}

/**
 * Says why a control in the dock is off, or missing on a new entry: another timer of its kind is running.
 * It only tells, like the overlap note it borrows its look from.
 */
export function DockNote({ text }: { text: string }) {
  return <p className="naptap-muted naptap-edit-overlap naptap-dock-note">{text}</p>;
}

/**
 * The page's one primary while a timer runs or a feed is paused; the page passes `quietSave` so
 * Guardar steps back. `running` is false for a paused feed: Terminar is there, but nothing is
 * ticking, so no pulse.
 */
export function StopButton({
  label,
  onClick,
  running = true,
}: {
  label: string;
  onClick: () => void;
  running?: boolean;
}) {
  return (
    <LogButton
      className="naptap-button naptap-button-primary naptap-edit-stop"
      glyph="stop"
      running={running}
      onClick={onClick}
    >
      {label}
    </LogButton>
  );
}

export function StartButton({
  label,
  action,
  onClick,
}: {
  label: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <LogButton
      className="naptap-button naptap-button-primary naptap-edit-start"
      data-action={action}
      glyph="start"
      onClick={onClick}
    >
      {label}
    </LogButton>
  );
}
