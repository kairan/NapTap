// Whether Início's state card (hint, gauge, Sono and Mamada) is folded away. A display
// preference of this phone, kept apart from the log so it never touches what a save protects.
export const NOW_CARD_HIDDEN_KEY = "naptap.sky.nowCardHidden";

export function readNowCardHidden(storage: Pick<Storage, "getItem"> | undefined): boolean {
  try {
    return storage?.getItem(NOW_CARD_HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

// A failed write only means the card opens again next time.
export function writeNowCardHidden(
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined,
  hidden: boolean,
): void {
  try {
    if (hidden) storage?.setItem(NOW_CARD_HIDDEN_KEY, "1");
    else storage?.removeItem(NOW_CARD_HIDDEN_KEY);
  } catch {
    // Storage full or blocked.
  }
}
