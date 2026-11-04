import { useState } from "react";

/** Holds the id of the timer this page started, so stopping it does not drop the page. */
export function useStartedId(openId: string | undefined): string | null {
  const [heldId, setHeldId] = useState<string | null>(openId ?? null);
  if (openId && heldId !== openId) setHeldId(openId);
  return heldId;
}
