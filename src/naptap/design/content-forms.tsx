"use client";

import { useState } from "react";
import { t } from "@/naptap/i18n.ts";
import { Drum, Wheel, WheelSep } from "@/naptap/logger/drum.tsx";
import { MeasureRow } from "@/naptap/logger/measure-row.tsx";
import { useMeasureField } from "@/naptap/logger/measure-field.ts";
import { NewEntryScreen } from "@/naptap/logger/new-entry-screen.tsx";
import { Card, DurationRow, EndRow, NoteRow, Row, StampRow } from "@/naptap/logger/rows.tsx";
import { SleepOverlapNote } from "@/naptap/logger/sleep-overlap-note.tsx";
import { secondsUnit, toDatetimeLocal } from "@/naptap/domain/time.ts";
import type { CustomEntry } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { ComponentCard, Phone, State } from "./board-parts.tsx";
import { SheetMirror } from "./content-sheets.tsx";
import { DesignLog, useDesign } from "./design-log.tsx";
import { DESIGN_NOW, DESIGN_NOW_MS } from "./fixtures.ts";
import { AfterFailedSave } from "./navigation.tsx";

const noop = () => {};

function AmountRow() {
  const { store } = useLog();
  const entry = store.entries.find((item): item is CustomEntry => item.id === "design-bottle-1530") ?? null;
  const field = useMeasureField(entry, "design-bottle", true);
  return <MeasureRow field={field} locale={store.locale} onEdit={noop} />;
}

export function RowsCard() {
  const { locale } = useDesign();
  const [at, setAt] = useState(() => toDatetimeLocal(new Date(2026, 8, 28, 14, 48)));
  const [pause, setPause] = useState(4 * 60_000);
  const [note, setNote] = useState("");
  return (
    <ComponentCard id="rows">
      <State label="Time and length chips" note="Live: tap a chip to open its wheels on a sheet">
        <div className="naptap-design-fill">
          <Card>
            <StampRow id="design-stamp" label={t(locale, "card.started")} value={at} locale={locale} onChange={setAt} />
            <DurationRow id="design-pause" label={t(locale, "card.pause")} valueMs={pause} locale={locale} onChange={setPause} />
            <EndRow label={t(locale, "card.ended")} at={new Date(2026, 8, 28, 16, 0).toISOString()} locale={locale} />
          </Card>
        </div>
      </State>
      <State label="Text, placeholder and amount" note="Fields stay 16px">
        <div className="naptap-design-fill">
          <DesignLog>
            <Card>
              <Row label={t(locale, "medicine.name")}>
                <input className="naptap-edit-input" aria-label={t(locale, "medicine.name")} defaultValue="Vitamina D" />
              </Row>
              <Row label={t(locale, "health.title")}>
                <input className="naptap-edit-input" aria-label={t(locale, "health.title")} placeholder={t(locale, "form.titleHint")} />
              </Row>
              <AmountRow />
            </Card>
          </DesignLog>
        </div>
      </State>
      <State label="Note" note="Its counter under it">
        <div className="naptap-design-fill">
          <Card>
            <NoteRow locale={locale} value={note} onChange={setNote} />
          </Card>
        </div>
      </State>
    </ComponentCard>
  );
}

export function WheelsCard() {
  const { locale } = useDesign();
  const [hour, setHour] = useState(DESIGN_NOW.getHours());
  const [minute, setMinute] = useState(DESIGN_NOW.getMinutes());
  const [h, setH] = useState(0);
  const [m, setM] = useState(12);
  const [s, setS] = useState(7);
  const [longH, setLongH] = useState(3);
  const [longM, setLongM] = useState(30);
  return (
    <ComponentCard id="wheels">
      <State label="On a sheet" note="What a form's chip opens; each wheel takes its whole side">
        <Phone>
          <SheetMirror extra=" naptap-pick-sheet">
            <header className="naptap-pick-head">
              <h2>{t(locale, "card.started")}</h2>
              <button type="button" className="naptap-button naptap-button-primary">
                {t(locale, "pick.done")}
              </button>
            </header>
            <Drum id="design-drum-sheet">
              <Wheel id="design-wheel-sheet-hour" label={t(locale, "pick.hour")} value={hour} max={23} onChange={setHour} />
              <WheelSep>:</WheelSep>
              <Wheel id="design-wheel-sheet-minute" label={t(locale, "pick.minute")} value={minute} max={59} onChange={setMinute} />
            </Drum>
          </SheetMirror>
        </Phone>
      </State>
      <State label="Time of day" note="24 hours; wraps round">
        <div className="naptap-glass naptap-edit-card naptap-design-fill">
          <Drum id="design-drum-time">
            <Wheel id="design-wheel-hour" label={t(locale, "pick.hour")} value={hour} max={23} onChange={setHour} />
            <WheelSep>:</WheelSep>
            <Wheel id="design-wheel-minute" label={t(locale, "pick.minute")} value={minute} max={59} onChange={setMinute} />
          </Drum>
        </div>
      </State>
      <State label="Length (with seconds)" note="0–23 hours, minutes, seconds, for pauses and feed sides">
        <div className="naptap-glass naptap-edit-card naptap-design-fill">
          <Drum id="design-drum-length">
            <Wheel id="design-wheel-h" label={t(locale, "pick.hour")} value={h} max={23} unit="h" onChange={setH} />
            <Wheel id="design-wheel-m" label={t(locale, "pick.minute")} value={m} max={59} unit="min" onChange={setM} />
            <Wheel id="design-wheel-s" label={t(locale, "pick.second")} value={s} max={59} unit={secondsUnit(locale)} onChange={setS} />
          </Drum>
        </div>
      </State>
      <State label="Length (hours and minutes)" note="0–48 hours and minutes, no seconds, for reminders">
        <div className="naptap-glass naptap-edit-card naptap-design-fill">
          <Drum id="design-drum-length-hm">
            <Wheel id="design-wheel-long-h" label={t(locale, "pick.hour")} value={longH} max={48} unit="h" onChange={setLongH} />
            <Wheel id="design-wheel-long-m" label={t(locale, "pick.minute")} value={longM} max={59} unit="min" onChange={setLongM} />
          </Drum>
        </div>
      </State>
    </ComponentCard>
  );
}

export function NoticesCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="notes">
      <State label="Refused: something missing" note="New medicine, Guardar with no name">
        <Phone>
          <AfterFailedSave>
            <NewEntryScreen target={{ kind: "medicine" }} onClose={noop} />
          </AfterFailedSave>
        </Phone>
      </State>
      <State label="Overlap note" note="Tells, never blocks Guardar">
        <div className="naptap-glass naptap-edit-card naptap-design-fill">
          <DesignLog>
            <SleepOverlapNote
              locale={locale}
              selfId={null}
              span={{
                startedAt: new Date(2026, 8, 28, 14, 30).toISOString(),
                endedAt: new Date(2026, 8, 28, 15, 10).toISOString(),
              }}
              now={DESIGN_NOW_MS}
            />
          </DesignLog>
        </div>
      </State>
    </ComponentCard>
  );
}
