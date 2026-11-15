"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { nightSprings, springs, TAP_SQUASH, TAP_SQUASH_NIGHT, type Spring, type SpringName } from "@/motion/springs.ts";
import { SHEET_EXIT_MS } from "@/motion/timing.ts";
import { t } from "@/naptap/i18n.ts";
import { ComponentCard, Group, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";
import { tokensMatching, useTokens } from "./use-tokens.ts";

const SPRING_NAMES: SpringName[] = ["tap", "release", "morph", "pop"];

/** ζ = c / (2√(km)): under 1 overshoots, 1 or more settles without. */
const dampingRatio = (spring: Spring) => spring.damping / (2 * Math.sqrt(spring.stiffness * spring.mass));

const springText = (spring: Spring) =>
  `k ${spring.stiffness} · c ${spring.damping} · m ${spring.mass} · ζ ${dampingRatio(spring).toFixed(2)}`;

export function MotionCard() {
  const tokens = useTokens();
  const [moved, setMoved] = useState(false);
  const durations = tokensMatching(tokens, /^--naptap-(duration|stagger)-/);
  const easings = tokensMatching(tokens, /^--naptap-ease-/);
  const longest = durations.find((token) => token.name === "--naptap-duration-450");
  return (
    <ComponentCard id="motion" wide>
      <div className="naptap-design-row">
        <button
          type="button"
          className="naptap-button naptap-button-primary naptap-design-play"
          aria-pressed={moved}
          onClick={() => setMoved((value) => !value)}
        >
          {moved ? "Play back" : "Play"}
        </button>
        <span className="naptap-design-note">
          Each dot crosses its track in its own duration. With reduced motion on, they jump. A closing logger page
          unmounts after SHEET_EXIT_MS = {SHEET_EXIT_MS} ms (src/motion/timing.ts).
        </span>
      </div>
      <div className={moved ? "naptap-design-tracks is-moved" : "naptap-design-tracks"}>
        <Group title="Durations, on --naptap-ease-out">
          {durations.map((token) => (
            <div key={token.name} className="naptap-design-track-row">
              <span className="naptap-design-token">
                {token.name}
                <span className="naptap-design-value">{token.value}</span>
              </span>
              <span className="naptap-design-track">
                <span className="naptap-design-dot" style={{ transitionDuration: `var(${token.name})` }} />
              </span>
            </div>
          ))}
        </Group>
        <Group title="Easings, over --naptap-duration-450">
          {easings.map((token) => (
            <div key={token.name} className="naptap-design-track-row">
              <span className="naptap-design-token">
                {token.name}
                <span className="naptap-design-value">{token.value}</span>
              </span>
              <span className="naptap-design-track">
                <span
                  className="naptap-design-dot"
                  style={{
                    transitionDuration: longest ? `var(${longest.name})` : undefined,
                    transitionTimingFunction: `var(${token.name})`,
                  }}
                />
              </span>
            </div>
          ))}
        </Group>
      </div>
    </ComponentCard>
  );
}

export function SpringsCard() {
  const { sky, locale } = useDesign();
  return (
    <ComponentCard id="springs" wide>
      <table className="naptap-design-table">
        <thead>
          <tr>
            <th scope="col">Spring</th>
            <th scope="col">Day (springs)</th>
            <th scope="col">Night (nightSprings)</th>
          </tr>
        </thead>
        <tbody>
          {SPRING_NAMES.map((name) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{springText(springs[name])}</td>
              <td>{springText(nightSprings[name])}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">squash</th>
            <td>
              scaleX {TAP_SQUASH.scaleX} · scaleY {TAP_SQUASH.scaleY}
            </td>
            <td>
              scaleX {TAP_SQUASH_NIGHT.scaleX} · scaleY {TAP_SQUASH_NIGHT.scaleY}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="naptap-design-states">
        <State label="Press and hold" note={`The ${sky === "night" ? "night" : "day"} springs, from this sky`}>
          <LogButton className="naptap-button naptap-button-primary naptap-design-wide">
            {t(locale, "action.sleep")}
          </LogButton>
        </State>
        <State label="Play ↔ stop morph" note="springs.morph, on a running timer's glyph">
          <MorphDemo />
        </State>
      </div>
    </ComponentCard>
  );
}

function MorphDemo() {
  const { locale } = useDesign();
  const [running, setRunning] = useState(false);
  return (
    <LogButton
      className="naptap-button naptap-button-primary naptap-design-wide"
      glyph={running ? "stop" : "start"}
      running={running}
      onClick={() => setRunning((value) => !value)}
    >
      {t(locale, running ? "timer.stop" : "timer.start")}
    </LogButton>
  );
}

export function FocusCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="focus">
      <State label="Tab to see focus" note="Secondary, primary, icon button">
        <div className="naptap-design-row">
          <button type="button" className="naptap-button naptap-design-pad">
            {t(locale, "action.fullForm")}
          </button>
          <button type="button" className="naptap-button naptap-button-primary naptap-design-pad">
            {t(locale, "timer.save")}
          </button>
          <button type="button" className="naptap-edit-icon-btn" aria-label={t(locale, "edit.back")}>
            <ArrowLeft aria-hidden="true" size={20} />
          </button>
        </div>
      </State>
    </ComponentCard>
  );
}

export function MinimumsCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="minimums">
      <State label="13px meta" note="--naptap-fs-meta: the smallest free text">
        <span className="naptap-edit-label">{t(locale, "card.notes")} · 18:04</span>
      </State>
      <State label="12px packed in" note="--naptap-fs-chip: a pill or badge, a circle's label, a button's second line, a label on Dia's track">
        <h1 className="naptap-design-pill-demo">
          <span className="naptap-journal-today">{t(locale, "date.today")}</span>
        </h1>
      </State>
      <State label="16px field" note="--naptap-fs-body or more, or iOS zooms">
        <input className="naptap-edit-input" aria-label={t(locale, "eventType.name")} defaultValue="Biberão" />
      </State>
      <State label="44px target" note="Round icon buttons and chips' tap rings">
        <button type="button" className="naptap-edit-icon-btn" aria-label={t(locale, "edit.back")}>
          <ArrowLeft aria-hidden="true" size={20} />
        </button>
      </State>
    </ComponentCard>
  );
}
