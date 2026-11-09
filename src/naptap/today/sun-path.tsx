import type { DayJournal, JournalEventKind } from "@/naptap/domain/journal-layout.ts";

// The arc is drawn in a 358 by 202 box (sky.css keeps the same ratio). The horizon sits 26 units
// above the bottom edge, where the 0h and 24h labels go.
const VIEW_W = 358;
const VIEW_H = 202;
const HORIZON = 176;

export function arcPoint(minute: number, offset = 0): [number, number] {
  const cx = VIEW_W / 2;
  const cy = HORIZON;
  const rx = 158;
  const ry = 140;
  const theta = Math.PI - (minute / 1440) * Math.PI;
  return [cx + (rx + offset) * Math.cos(theta), cy - (ry + offset) * Math.sin(theta)];
}

export function sunAnchor(minute: number): { left: string; top: string } {
  const [x, y] = arcPoint(minute);
  return { left: `${(x / VIEW_W) * 100}%`, top: `${(y / VIEW_H) * 100}%` };
}

function arcPolyline(startMinute: number, endMinute: number, offset: number, step = 4): string {
  const parts: string[] = [];
  let first = true;
  for (let minute = startMinute; minute <= endMinute; minute += step) {
    const [x, y] = arcPoint(minute, offset);
    parts.push(`${first ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
    first = false;
  }
  if (endMinute % step !== 0) {
    const [x, y] = arcPoint(endMinute, offset);
    parts.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join("");
}

function eventMark(kind: JournalEventKind): { offset: number; radius: number; className: string } {
  if (kind === "breast") return { offset: 14, radius: 3.2, className: "sky-arc-feed" };
  if (kind === "diaper") return { offset: -14, radius: 2.8, className: "sky-arc-diaper" };
  if (kind === "medicine") return { offset: -14, radius: 2.8, className: "sky-arc-medicine" };
  if (kind === "health") return { offset: -14, radius: 2.8, className: "sky-arc-health" };
  return { offset: -14, radius: 2.8, className: "sky-arc-custom" };
}

const ARC_LABELS: { minute: number; text: string; lift: number }[] = [
  { minute: 0, text: "0h", lift: 0 },
  { minute: 360, text: "6h", lift: 26 },
  { minute: 720, text: "12h", lift: 26 },
  { minute: 1080, text: "18h", lift: 26 },
  { minute: 1440, text: "24h", lift: 0 },
];

type SunPathProps = {
  journal: DayJournal;
  /** The typical stretch of being awake for the baby's age, drawn ahead of the sun. */
  wakeBand?: { startMinute: number; endMinute: number } | null;
};

export function SunPath({ journal, wakeBand = null }: SunPathProps) {
  const nowMinute = journal.now?.minute ?? null;
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="sky-arc-svg" aria-hidden="true">
      <line x1="-16" y1={HORIZON} x2="374" y2={HORIZON} className="sky-arc-horizon" />
      <path d={arcPolyline(0, 1440, 0, 8)} className="sky-arc-track" />
      {nowMinute !== null ? (
        <path d={arcPolyline(0, nowMinute, 0, 4)} className="sky-arc-past" />
      ) : null}
      {wakeBand ? (
        <path
          d={arcPolyline(wakeBand.startMinute, wakeBand.endMinute, 0)}
          className="sky-arc-typical"
          data-testid="sky-wake-band"
        />
      ) : null}
      {journal.sleepBlocks.map((block) => (
        <path
          key={block.id}
          d={arcPolyline(
            block.startMinute,
            Math.min(1440, Math.max(block.endMinute, block.startMinute + 2)),
            0,
          )}
          className={block.open ? "sky-arc-sleep sky-arc-sleep-open" : "sky-arc-sleep"}
        />
      ))}
      {journal.eventRows.map((row) => {
        const mark = eventMark(row.kind);
        const [cx, cy] = arcPoint(row.minute, mark.offset);
        return (
          <circle
            key={row.id}
            cx={cx.toFixed(1)}
            cy={cy.toFixed(1)}
            r={mark.radius}
            className={mark.className}
          />
        );
      })}
      {ARC_LABELS.map((label) => {
        const [x, y] =
          label.lift === 0
            ? [arcPoint(label.minute)[0], HORIZON + 14]
            : arcPoint(label.minute, label.lift);
        return (
          <text key={label.text} x={x.toFixed(1)} y={y.toFixed(1)} className="sky-arc-label">
            {label.text}
          </text>
        );
      })}
    </svg>
  );
}
