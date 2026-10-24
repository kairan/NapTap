import type { DaybookState } from "../daybook/types.ts";

type Listener = (copied: DaybookState) => void;

const listeners = new Set<Listener>();

/**
 * Tells whoever is listening that the cloud copy now holds `copied`: an upload was answered
 * 200, or nothing was waiting. The assistant inbox acks the rows it applied once this fires
 * (ADR 0002, section 4); the upload loop knows nothing of the inbox.
 */
export function emitCopySynced(copied: DaybookState): void {
  for (const listener of [...listeners]) listener(copied);
}

export function onCopySynced(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
