"use client";

import { useState } from "react";
import { ICON_LABEL } from "@/naptap/event-type/event-type-draft.ts";
import { t } from "@/naptap/i18n.ts";
import { EVENT_COLORS, EVENT_ICONS, type ActivityKind, type EventColor, type EventIcon } from "@/naptap/domain/types.ts";
import { ActivityGlyph, EVENT_ICON } from "@/naptap/ui/activity-glyph";
import { DiaperConditionIcons } from "@/naptap/ui/diaper-icons.tsx";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import type { SleepLook } from "@/naptap/ui/activity-glyph";
import { colorClass, colorLabel } from "@/naptap/ui/event-color.ts";
import { Card } from "@/naptap/logger/rows.tsx";
import { ComponentCard, Group, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";

const KINDS: ActivityKind[] = ["sleep", "breast", "diaper", "medicine", "health"];

export function GlyphCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="glyph" wide>
      <Group title="Built-in activities: circle and row sizes">
        <div className="naptap-design-row">
          {KINDS.map((kind) => (
            <span key={kind} className="naptap-design-inline">
              <ActivityGlyph kind={kind} size="circle" />
              <ActivityGlyph kind={kind} size="row" />
              {t(locale, `orb.${kind}`)}
            </span>
          ))}
        </div>
      </Group>
      <Group title="What a diaper held (beside the word, never instead of it)">
        <div className="naptap-design-row">
          {(["wet", "dirty", "both"] as const).map((condition) => (
            <span key={condition} className="naptap-design-inline">
              <DiaperConditionIcons condition={condition} />
              {t(locale, `diaper.${condition}`)}
            </span>
          ))}
        </div>
      </Group>
      <Group title="Every custom icon, in its own tone">
        <div className="naptap-design-icons">
          {EVENT_ICONS.map((icon) => (
            <span key={icon} className="naptap-design-icon">
              <ActivityGlyph kind="custom" icon={icon} size="circle" />
              <span className="naptap-design-token">{t(locale, ICON_LABEL[icon])}</span>
            </span>
          ))}
        </div>
      </Group>
    </ComponentCard>
  );
}

const SLEEP_LOOKS: { look: SleepLook; label: string; note: string }[] = [
  { look: { kind: "nap", running: false }, label: "Nap", note: "Lavender moon, Dia" },
  { look: { kind: "night", running: false }, label: "Night", note: "Lunar blue moon with a star, Noite" },
  { look: { kind: "nap", running: true }, label: "Nap running", note: "Brighter lavender, a breathing dot, Ativo" },
  { look: { kind: "night", running: true }, label: "Night running", note: "The moon with a star stays" },
];

export function SleepKindCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="sleep-kind">
      {SLEEP_LOOKS.map(({ look, label, note }) => (
        <State key={label} label={label} note={note}>
          <span className="naptap-design-inline">
            <ActivityGlyph kind="sleep" sleep={look} size="circle" />
            <ActivityGlyph kind="sleep" sleep={look} size="row" />
            <SleepTag look={look} locale={locale} />
          </span>
        </State>
      ))}
    </ComponentCard>
  );
}

// Mirrors swatch() and the icon buttons of src/naptap/event-type/event-type-screen.tsx, which
// draws them inside its PickerSheets: same classes and aria-pressed, so event-type.css styles
// them as the sheets do.
function ColourGrid({ picked, onPick }: { picked: EventColor; onPick: (color: EventColor) => void }) {
  const { locale } = useDesign();
  return (
    <div className="naptap-event-type-colors" role="group" aria-label={t(locale, "eventType.colorLabel")}>
      {EVENT_COLORS.map((choice) => (
        <button
          key={choice}
          type="button"
          className={`naptap-event-type-color${colorClass({ color: choice })}`}
          aria-label={colorLabel(locale, choice)}
          aria-pressed={picked === choice}
          onClick={() => onPick(choice)}
        >
          <span className="naptap-event-type-dot" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

function IconGrid({ color, picked, onPick }: { color: EventColor; picked: EventIcon; onPick: (icon: EventIcon) => void }) {
  const { locale } = useDesign();
  return (
    <div className="naptap-event-type-icons" role="group" aria-label={t(locale, "eventType.iconLabel")}>
      {EVENT_ICONS.map((choice) => {
        const Icon = EVENT_ICON[choice];
        return (
          <button
            key={choice}
            type="button"
            className={`naptap-event-type-icon${colorClass({ color })}`}
            aria-label={t(locale, ICON_LABEL[choice])}
            aria-pressed={picked === choice}
            onClick={() => onPick(choice)}
          >
            <Icon aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export function EventColourCard() {
  const [color, setColor] = useState<EventColor>("turquoise");
  const [icon, setIcon] = useState<EventIcon>("bath");
  return (
    <ComponentCard id="event-colour" wide>
      <State label="Colours, one picked" note="Live: pick one, and the icons take it">
        <ColourGrid picked={color} onPick={setColor} />
      </State>
      <State label="Icons in the picked colour" note="White icons keep their own tone">
        <IconGrid color={color} picked={icon} onPick={setIcon} />
      </State>
    </ComponentCard>
  );
}

// Mirrors Switch in src/naptap/event-type/event-type-screen.tsx (a local function there).
function SwitchRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="naptap-edit-row naptap-event-type-switch"
      onClick={onToggle}
    >
      <span className="naptap-edit-label">{label}</span>
      <span className="naptap-event-type-track" aria-hidden="true">
        <span className="naptap-event-type-thumb" />
      </span>
    </button>
  );
}

export function SwitchCard() {
  const { locale } = useDesign();
  const [amount, setAmount] = useState(false);
  const [timed, setTimed] = useState(true);
  return (
    <ComponentCard id="switch">
      <State label="Off and on" note="Live: aria-checked flips">
        <div className="naptap-design-fill">
          <Card>
            <SwitchRow label={t(locale, "eventType.amount")} on={amount} onToggle={() => setAmount((v) => !v)} />
            <SwitchRow label={t(locale, "eventType.timer")} on={timed} onToggle={() => setTimed((v) => !v)} />
          </Card>
        </div>
      </State>
    </ComponentCard>
  );
}
