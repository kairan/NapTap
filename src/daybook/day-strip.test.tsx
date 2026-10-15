import assert from "node:assert/strict";
import { test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DayStrip } from "@/daybook/day-strip";
import type { StripDay } from "@/daybook/view";

const emptyDay: StripDay = {
  key: "2026-09-28",
  weekday: "seg",
  bars: [],
  marks: [],
};

test("DayStrip names an unknown custom type without a leading comma", () => {
  const day: StripDay = {
    ...emptyDay,
    marks: [
      {
        kind: "custom",
        typeId: "missing-type",
        icon: "star",
        minute: 14 * 60 + 30,
        endMinute: null,
      },
    ],
  };
  const html = renderToStaticMarkup(
    <DayStrip
      day={day}
      showNow={false}
      labels={{ locale: "pt", eventTypes: [] }}
    />,
  );
  assert.match(html, /aria-label="Novo, 14:30"/);
  assert.doesNotMatch(html, /aria-label=", /);
});
