export function closeLogger(input: {
  confirmOpen: boolean;
  dismissConfirm: () => void;
  dirty: boolean;
  askDiscard: () => void;
  close: () => void;
}): void {
  if (input.confirmOpen) {
    input.dismissConfirm();
    return;
  }
  if (input.dirty) {
    input.askDiscard();
    return;
  }
  input.close();
}

export function afterSuccessfulSave(saved: boolean, done: () => void): void {
  if (!saved) return;
  done();
}
