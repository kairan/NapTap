"use client";

import { useSyncExternalStore } from "react";

/** One token from tokens.css: its name and the value the browser resolved for it. */
export type Token = { name: string; value: string };

const EMPTY: Token[] = [];
let cached: Token[] = EMPTY;

// The tokens are read from the stylesheets the page loaded, not from a copy: the :root rule of
// tokens.css is the only one that defines --naptap-* names, and getComputedStyle resolves each
// (a var() inside one is substituted), so a swatch shows what the app paints.
function scan(): Token[] {
  const names = new Set<string>();
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSStyleRule) || rule.selectorText !== ":root") continue;
      for (let index = 0; index < rule.style.length; index += 1) {
        const name = rule.style.item(index);
        if (name.startsWith("--naptap-")) names.add(name);
      }
    }
  }
  if (names.size === 0) return EMPTY;
  const computed = getComputedStyle(document.documentElement);
  return [...names].map((name) => ({ name, value: computed.getPropertyValue(name).trim() }));
}

function snapshot(): Token[] {
  if (cached === EMPTY) cached = scan();
  return cached;
}

function subscribe(onChange: () => void) {
  // A stylesheet that arrives after the board mounted (a slow dev compile) is read on load.
  const reread = () => {
    cached = scan();
    onChange();
  };
  window.addEventListener("load", reread);
  return () => window.removeEventListener("load", reread);
}

export function useTokens(): Token[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** The tokens whose name matches, in the order tokens.css writes them. */
export function tokensMatching(tokens: Token[], pattern: RegExp): Token[] {
  return tokens.filter((token) => pattern.test(token.name));
}
