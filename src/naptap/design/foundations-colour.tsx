"use client";

import { skyPhase, type SkyAppearance } from "@/naptap/domain/appearance.ts";
import { t } from "@/naptap/i18n.ts";
import { EVENT_ICONS, type ActivityKind } from "@/naptap/domain/types.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { ComponentCard, Group, State, Swatch } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";
import { tokensMatching, useTokens, type Token } from "./use-tokens.ts";

const SKIES: SkyAppearance[] = ["dawn", "day", "dusk", "night"];

// The hour each sky begins, read back through the app's own skyPhase so the card cannot drift
// from appearance.ts.
const SKY_START_HOUR: Record<SkyAppearance, number> = { dawn: 6, day: 9, dusk: 17, night: 21 };

const KINDS: ActivityKind[] = ["sleep", "breast", "diaper", "medicine", "health"];

export function SkiesCard() {
  const { locale } = useDesign();
  const tokens = useTokens();
  return (
    <ComponentCard id="skies">
      {SKIES.map((sky) => {
        const hour = SKY_START_HOUR[sky];
        const confirmed = skyPhase(new Date(2026, 8, 28, hour, 0)) === sky;
        return (
          <State
            key={sky}
            label={`${sky[0].toUpperCase()}${sky.slice(1)} (${t(locale, `sky.theme.${sky}`)})`}
            note={`From ${String(hour).padStart(2, "0")}:00${confirmed ? "" : " (appearance.ts disagrees)"}, or pinned on Conta`}
          >
            <div className={`naptap-design-sky sky-${sky}`}>
              <span className="naptap-design-sky-name naptap-serif">18:04</span>
              <span className="naptap-design-sky-glass naptap-glass">.naptap-glass</span>
            </div>
            <div className="naptap-design-swatches is-tight">
              {tokensMatching(tokens, new RegExp(`^--naptap-sky-${sky}-`)).map((token) => (
                <Swatch key={token.name} token={token} />
              ))}
            </div>
          </State>
        );
      })}
    </ComponentCard>
  );
}

function SwatchGrid({ tokens }: { tokens: Token[] }) {
  if (tokens.length === 0) return <p className="naptap-design-empty">The stylesheets are still loading.</p>;
  return (
    <div className="naptap-design-swatches">
      {tokens.map((token) => (
        <Swatch key={token.name} token={token} />
      ))}
    </div>
  );
}

/** The event type swatches as the picker lays them out: neutrals, then each hue light, base, deep. */
function EventPalette({ tokens }: { tokens: Token[] }) {
  const hues = new Map<string, Token[]>();
  for (const token of tokens) {
    const hue = token.name.replace("--naptap-event-", "").replace(/-(light|deep)$/, "");
    hues.set(hue, [...(hues.get(hue) ?? []), token]);
  }
  return (
    <div className="naptap-design-palette">
      {[...hues].map(([hue, shades]) => (
        <div key={hue} className="naptap-design-palette-row">
          <span className="naptap-design-token">{hue}</span>
          {shades.map((token) => (
            <span
              key={token.name}
              className="naptap-design-chip"
              title={`${token.name}: ${token.value}`}
              style={{ background: `var(${token.name})` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ColourCard() {
  const { locale } = useDesign();
  const tokens = useTokens();
  return (
    <ComponentCard id="colour" wide>
      <Group title="Light and ink: text, hairlines, glass fills; moon and lavender at night">
        <SwatchGrid tokens={tokensMatching(tokens, /^--naptap-(white|black|ink|moon|lavender|now)(-|$)/)} />
      </Group>
      <Group title="Glass: one base per sky, the alpha is the strength">
        <SwatchGrid tokens={tokensMatching(tokens, /^--naptap-glass-(a\d|dawn|day|dusk|night)/)} />
      </Group>
      <Group title="Activities: the glyph tone of each built-in (.naptap-glyph-*)">
        <div className="naptap-design-row">
          {KINDS.map((kind) => (
            <span key={kind} className="naptap-design-inline">
              <ActivityGlyph kind={kind} size="row" />
              {t(locale, `orb.${kind}`)}
            </span>
          ))}
        </div>
        <SwatchGrid tokens={tokensMatching(tokens, /^--naptap-(sleep|breast|medicine|diaper|health)$/)} />
      </Group>
      <Group title="Event type colours: white, five neutrals, then each hue light · base · deep">
        <EventPalette tokens={tokensMatching(tokens, /^--naptap-event-/)} />
      </Group>
      <Group title="Event type icon tones (--tone on .naptap-glyph-icon-*)">
        <div className="naptap-design-icons">
          {EVENT_ICONS.map((icon) => (
            <span key={icon} className="naptap-design-icon" title={`--naptap-icon-${icon}`}>
              <ActivityGlyph kind="custom" icon={icon} size="row" />
              <span className="naptap-design-token">{icon}</span>
            </span>
          ))}
        </div>
      </Group>
      <Group title="Palette: every other colour by hue and lightness. Reach for a role above first">
        <SwatchGrid tokens={tokensMatching(tokens, /^--naptap-(rose|coral|peach|amber|green|teal|cyan|blue|indigo|violet|pink|gray)-/)} />
      </Group>
    </ComponentCard>
  );
}
