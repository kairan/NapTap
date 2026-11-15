"use client";

import type { CSSProperties, ReactNode } from "react";
import { catalogEntry, type CatalogId } from "./catalog.ts";
import { useDesign } from "./design-log.tsx";
import type { Token } from "./use-tokens.ts";

/** One section of the board: Foundations, Navigation, Content or Flows. */
export function Section({ id, title, intro, children }: { id: string; title: string; intro: string; children: ReactNode }) {
  return (
    <section id={id} className="naptap-design-section" aria-labelledby={`${id}-title`}>
      <header className="naptap-design-section-head">
        <h2 id={`${id}-title`} className="naptap-serif">
          {title}
        </h2>
        <p>{intro}</p>
      </header>
      {children}
    </section>
  );
}

/**
 * One component's card: its name (and the pt-PT label a parent sees), its states side by side,
 * when to use it and when not, and where it lives. The words come from catalog.ts.
 */
export function ComponentCard({
  id,
  wide = false,
  children,
}: {
  id: CatalogId;
  /** States that need a whole row each (a phone frame, a strip of steps). */
  wide?: boolean;
  children: ReactNode;
}) {
  const entry = catalogEntry(id);
  return (
    <article id={`design-${id}`} className="naptap-design-card naptap-glass" data-design-card={id}>
      <header className="naptap-design-card-head">
        <h3>
          {entry.name}
          {entry.label ? <span className="naptap-design-card-label"> ({entry.label})</span> : null}
        </h3>
      </header>
      <div className={wide ? "naptap-design-states is-wide" : "naptap-design-states"}>{children}</div>
      <dl className="naptap-design-guide">
        <div>
          <dt>When to use</dt>
          <dd>{entry.when}</dd>
        </div>
        <div>
          <dt>Don&apos;t</dt>
          <dd>{entry.dont}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>
            {entry.source.map((path) => (
              <code key={path} className="naptap-design-source">
                {path}
              </code>
            ))}
          </dd>
        </div>
      </dl>
    </article>
  );
}

/** One labelled state inside a card (Default, Pressed, Running, Disabled, …). */
export function State({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <figure className="naptap-design-state">
      <div className="naptap-design-stage">{children}</div>
      <figcaption>
        <b>{label}</b>
        {note ? <span>{note}</span> : null}
      </figcaption>
    </figure>
  );
}

/**
 * A phone-sized frame in the board's sky. Positioned, so the app's absolute pieces (the tab bar,
 * sheets, the dock) sit inside it as they sit inside the app's <main>, and transformed, so a
 * position: fixed piece (the assistant toast) is held by it too.
 */
export function Phone({ children, size = "full" }: { children: ReactNode; size?: "short" | "medium" | "full" }) {
  const { sky } = useDesign();
  return <div className={`naptap-design-phone sky-${sky}${size === "full" ? "" : ` is-${size}`}`}>{children}</div>;
}

/** A row of step frames with a caption under each, for a flow. */
export function Steps({ children }: { children: ReactNode }) {
  return <ol className="naptap-design-steps">{children}</ol>;
}

export function Step({ n, caption, children }: { n: number; caption: string; children: ReactNode }) {
  return (
    <li className="naptap-design-step">
      {children}
      <p className="naptap-design-caption">
        <b>{n}</b>
        {caption}
      </p>
    </li>
  );
}

/** A colour token: the colour itself, its name and the value the browser resolved. */
export function Swatch({ token, title }: { token: Token; title?: string }) {
  return (
    <div className="naptap-design-swatch">
      <span className="naptap-design-chip" style={{ background: `var(${token.name})` } as CSSProperties} />
      <span className="naptap-design-token">{title ?? token.name}</span>
      <span className="naptap-design-value">{token.value}</span>
    </div>
  );
}

/** A small heading inside a card, over one group of tokens or states. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="naptap-design-group">
      <h4>{title}</h4>
      {children}
    </div>
  );
}
