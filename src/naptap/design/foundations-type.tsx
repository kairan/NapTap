"use client";

import type { CSSProperties } from "react";
import { ComponentCard, Group } from "./board-parts.tsx";
import { tokensMatching, useTokens, type Token } from "./use-tokens.ts";

// Every specimen reads its token through var() in an inline style: the board shows the scale
// tokens.css holds today, including a step added after this file was written.
const v = (token: Token) => `var(${token.name})`;

function TokenRow({ token, style, sample }: { token: Token; style: CSSProperties; sample: string }) {
  return (
    <div className="naptap-design-scale-row">
      <span className="naptap-design-token">
        {token.name}
        <span className="naptap-design-value">{token.value}</span>
      </span>
      <span className="naptap-design-specimen" style={style}>
        {sample}
      </span>
    </div>
  );
}

export function TypeCard() {
  const tokens = useTokens();
  return (
    <ComponentCard id="type" wide>
      <Group title="Size: Geist (the interface) and Fraunces (--naptap-font-display)">
        {tokensMatching(tokens, /^--naptap-fs-/).map((token) => (
          <div key={token.name} className="naptap-design-scale-row">
            <span className="naptap-design-token">
              {token.name}
              <span className="naptap-design-value">{token.value}</span>
            </span>
            <span className="naptap-design-specimen" style={{ fontSize: v(token) }}>
              Sono 1h 12min
            </span>
            <span className="naptap-design-specimen naptap-serif" style={{ fontSize: v(token) }}>
              18:04
            </span>
          </div>
        ))}
      </Group>
      <Group title="Weight">
        {tokensMatching(tokens, /^--naptap-weight-/).map((token) => (
          <TokenRow key={token.name} token={token} style={{ fontWeight: v(token) }} sample="Amamentação · Dormir agora" />
        ))}
      </Group>
      <Group title="Leading (line height)">
        {tokensMatching(tokens, /^--naptap-leading-/).map((token) => (
          <TokenRow
            key={token.name}
            token={token}
            style={{ lineHeight: v(token), maxWidth: "16em" }}
            sample="Próximo sono por volta das 19:10, two lines at this leading."
          />
        ))}
      </Group>
      <Group title="Tracking (letter spacing)">
        {tokensMatching(tokens, /^--naptap-tracking-/).map((token) => (
          <TokenRow key={token.name} token={token} style={{ letterSpacing: v(token) }} sample="BEBÉ · Isaac" />
        ))}
      </Group>
      <Group title="Families">
        {tokensMatching(tokens, /^--naptap-font-/).map((token) => (
          <TokenRow key={token.name} token={token} style={{ fontFamily: v(token) }} sample="Segunda, 28 de setembro" />
        ))}
      </Group>
    </ComponentCard>
  );
}

export function SpaceCard() {
  const tokens = useTokens();
  return (
    <ComponentCard id="space" wide>
      <Group title="--naptap-space-*: padding, margin and gap">
        {tokensMatching(tokens, /^--naptap-space-/).map((token) => (
          <div key={token.name} className="naptap-design-scale-row">
            <span className="naptap-design-token">
              {token.name}
              <span className="naptap-design-value">{token.value}</span>
            </span>
            <span className="naptap-design-space" style={{ width: v(token) }} />
          </div>
        ))}
      </Group>
      <Group title="Layout">
        {tokensMatching(tokens, /^--naptap-(safe|dock-clearance|ring-width)$/).map((token) => (
          <div key={token.name} className="naptap-design-scale-row">
            <span className="naptap-design-token">
              {token.name}
              <span className="naptap-design-value">{token.value || "0px here"}</span>
            </span>
          </div>
        ))}
      </Group>
    </ComponentCard>
  );
}

export function RadiusCard() {
  const tokens = useTokens();
  return (
    <ComponentCard id="radius" wide>
      <div className="naptap-design-tiles">
        {tokensMatching(tokens, /^--naptap-radius-/).map((token) => (
          <div key={token.name} className="naptap-design-tile">
            <span className="naptap-design-radius" style={{ borderRadius: v(token) }} />
            <span className="naptap-design-token">{token.name.replace("--naptap-", "")}</span>
            <span className="naptap-design-value">{token.value}</span>
          </div>
        ))}
      </div>
    </ComponentCard>
  );
}

export function DepthCard() {
  const tokens = useTokens();
  const shadows = tokensMatching(tokens, /^--naptap-(edge|glow|ring|shadow)-/).filter(
    (token) => token.name !== "--naptap-ring-width",
  );
  return (
    <ComponentCard id="depth" wide>
      <Group title="Shadows, rings, glows and edges (box-shadow)">
        <div className="naptap-design-tiles">
          {shadows.map((token) => (
            <div key={token.name} className="naptap-design-tile">
              <span className="naptap-design-depth" style={{ boxShadow: v(token) }} />
              <span className="naptap-design-token">{token.name.replace("--naptap-", "")}</span>
            </div>
          ))}
        </div>
      </Group>
      <Group title="Glass: .naptap-glass over the sky, blurred by --naptap-glass-filter">
        <div className="naptap-design-glass-demo">
          <span className="naptap-design-glass-dots" aria-hidden="true" />
          <div className="naptap-glass naptap-design-glass-pane">
            <b>.naptap-glass</b>
            <span>Cards, lists, panels and the tab bar.</span>
          </div>
        </div>
      </Group>
    </ComponentCard>
  );
}
