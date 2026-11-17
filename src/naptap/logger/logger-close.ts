/**
 * The one question open over a logger page: removing something else the page lists (an event
 * type), removing the entry, or losing unsaved changes. One value, so two cannot be open at once.
 */
export type Confirm = "other" | "delete" | "discard" | null;

/** What Back (or Escape) does: answer the open question with "no", ask before changes are lost, or close. */
export function backStep(confirm: Confirm, dirty: boolean): "dismiss" | "ask-discard" | "close" {
  switch (confirm) {
    case "other":
    case "delete":
    case "discard":
      return "dismiss";
    case null:
      return dirty ? "ask-discard" : "close";
  }
}

export function afterSuccessfulSave(saved: boolean, done: () => void): void {
  if (!saved) return;
  done();
}
