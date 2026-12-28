"use client";

import { useEffect, useRef } from "react";

// A row that scrolls sideways (the orbs on Hoje, the days on Dia). A mouse wheel moves it too,
// so a desktop without a trackpad can reach what is off screen, and data-more-start /
// data-more-end mark the edges that hide items so the CSS can fade them.
export function useSideScroll(itemCount: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const mark = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.toggleAttribute("data-more-start", row.scrollLeft > 1);
      row.toggleAttribute("data-more-end", row.scrollLeft < max - 1);
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 0) return;
      // At either end, let the page scroll instead.
      if (event.deltaY < 0 ? row.scrollLeft <= 0 : row.scrollLeft >= max - 1) return;
      event.preventDefault();
      const step = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + step));
    };
    mark();
    row.addEventListener("scroll", mark, { passive: true });
    row.addEventListener("wheel", onWheel, { passive: false });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mark);
    observer?.observe(row);
    // An item can widen where it is (a time under an activity), which moves the edge but not the row.
    for (const item of row.children) observer?.observe(item);
    return () => {
      row.removeEventListener("scroll", mark);
      row.removeEventListener("wheel", onWheel);
      observer?.disconnect();
    };
  }, [itemCount]);
  return ref;
}
