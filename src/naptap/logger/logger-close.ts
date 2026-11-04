export type LoggerConfirm = {
  open: boolean;
  dismiss: () => void;
};

export function closeLogger(input: {
  confirms: readonly LoggerConfirm[];
  dirty: boolean;
  askDiscard: () => void;
  close: () => void;
}): void {
  const openConfirm = input.confirms.find((confirm) => confirm.open);
  if (openConfirm) {
    openConfirm.dismiss();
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
