"use client";

import { LogButton } from "@/motion/log-button.tsx";

/** Takes a stopped timer back to running, from its edit page. */
export function ResumeButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <LogButton className="naptap-button naptap-button-primary naptap-edit-stop" glyph="start" onClick={onClick}>
      {label}
    </LogButton>
  );
}

/** `running` is false for a paused feed: Terminar is there, but nothing is ticking, so no pulse. */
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
