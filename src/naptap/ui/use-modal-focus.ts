"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Keeps focus inside an open modal sheet. Focus moves in, everything else on the page goes
 * inert (the same idiom as the collapsed summary on Hoje), Tab wraps at either end, and
 * focus goes back when the sheet closes. Escape stays with the caller, whose close differs.
 *
 * The dim behind the sheet carries `data-modal-scrim` so it stays live: a tap on it still
 * closes the sheet.
 *
 * Declare it before any effect of the caller's that moves focus on close: the page is live
 * again by the time that one runs.
 */
export function useModalFocus(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  returnFocus?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const sheet = ref.current;
    if (!active || !sheet) return;
    const opener = returnFocus?.current ?? document.activeElement;
    const focusables = () =>
      [...sheet.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => !el.hasAttribute("disabled"),
      );

    // Siblings of the sheet and of each of its ancestors, up to the body. One that was
    // already inert belongs to someone else and is left as it was. A `role="alert"` sibling
    // stays live: the page-level save-failed notice must still be read while a sheet is open.
    // One nested inside a sealed region (a field's problem text in the form behind a confirm)
    // goes inert with it: it is behind the modal, and the dialog is what the user is answering.
    const sealed: Element[] = [];
    for (
      let node: Element | null = sheet;
      node && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement?.children ?? []) {
        if (
          sibling === node ||
          sibling.hasAttribute("data-modal-scrim") ||
          sibling.hasAttribute("inert") ||
          sibling.getAttribute("role") === "alert"
        ) {
          continue;
        }
        sibling.setAttribute("inert", "");
        sealed.push(sibling);
      }
    }

    if (!sheet.contains(document.activeElement)) focusables()[0]?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const here = document.activeElement;
      if (event.shiftKey && (here === first || !sheet.contains(here))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (here === last || !sheet.contains(here))) {
        event.preventDefault();
        first.focus();
      }
    };
    // On the document, not the sheet: when focus has slipped out (a tap on the page, a control
    // portaled elsewhere) the next Tab still comes back in.
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      for (const el of sealed) el.removeAttribute("inert");
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [ref, active, returnFocus]);
}
