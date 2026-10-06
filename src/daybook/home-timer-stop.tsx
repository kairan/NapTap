import { Square } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityKind } from "./types.ts";

export function HomeTimerStopButton({
  kind,
  label,
  onClick,
}: {
  kind: Extract<ActivityKind, "sleep" | "breast">;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-action="stop-timer"
      data-kind={kind}
      aria-label={label}
      className={cn("daybook-timer-stop", `daybook-timer-stop-${kind}`)}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <Square className="size-3 fill-current" aria-hidden="true" />
    </button>
  );
}
