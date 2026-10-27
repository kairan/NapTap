/**
 * Shared spring presets for NapTap micro-interactions.
 *
 * Tweak these numbers — they are the whole feel. Motion uses a mass-spring-damper:
 *   stiffness  (k)  how sharply it pulls toward the target (higher = snappier)
 *   damping    (c)  how quickly bounce dies (higher = less overshoot)
 *   mass       (m)  how heavy the thing feels (higher = more inertia)
 *
 * Approximate settle time (to ~5% of rest):  3 / (ζ ω)
 *   ω = sqrt(k / m)           natural frequency in rad/s
 *   ζ = c / (2 * sqrt(k m))   damping ratio; < 1 is bouncy, ≥ 1 is not
 *
 * Day presets stay underdamped (ζ ≈ 0.43–0.47) so a tap overshoots once and
 * lands. Night presets raise damping (ζ ≈ 0.7) so the same motion is calmer
 * for half-asleep use. Every preset is meant to settle in about 150–350 ms.
 *
 * Later work (toggles, toasts, mascot) should import from here rather than
 * inventing new springs, so the app stays one instrument.
 */

export type Spring = {
  type: "spring";
  stiffness: number;
  damping: number;
  mass: number;
};

export type SpringName = "tap" | "release" | "morph" | "pop";

export type SpringSet = Record<SpringName, Spring>;

/** Instant swap: prefers-reduced-motion. No interpolation. */
export const INSTANT = { duration: 0 } as const;

/**
 * Day sky. Playful squash-and-stretch, one visible bounce, then still.
 *
 *   tap      press squash:   k=780 m=0.70 c=22  → ζ≈0.47  settle ≈190 ms
 *   release  elastic return: k=520 m=0.65 c=16  → ζ≈0.43  settle ≈250 ms
 *   morph    play↔stop:      k=560 m=0.70 c=20  → ζ≈0.45  settle ≈230 ms
 *   pop      saved burst:    k=680 m=0.55 c=18  → ζ≈0.47  settle ≈200 ms
 */
export const springs: SpringSet = {
  tap: { type: "spring", stiffness: 780, damping: 22, mass: 0.7 },
  release: { type: "spring", stiffness: 520, damping: 16, mass: 0.65 },
  morph: { type: "spring", stiffness: 560, damping: 20, mass: 0.7 },
  pop: { type: "spring", stiffness: 680, damping: 18, mass: 0.55 },
};

/**
 * Night sky. Same duration band, less overshoot, smaller squash (see TAP_SQUASH_NIGHT).
 *
 *   tap      k=620 m=0.80 c=28  → ζ≈0.63  settle ≈170 ms
 *   release  k=460 m=0.75 c=26  → ζ≈0.70  settle ≈180 ms
 *   morph    k=480 m=0.80 c=28  → ζ≈0.71  settle ≈180 ms
 *   pop      k=540 m=0.70 c=26  → ζ≈0.67  settle ≈180 ms
 */
export const nightSprings: SpringSet = {
  tap: { type: "spring", stiffness: 620, damping: 28, mass: 0.8 },
  release: { type: "spring", stiffness: 460, damping: 26, mass: 0.75 },
  morph: { type: "spring", stiffness: 480, damping: 28, mass: 0.8 },
  pop: { type: "spring", stiffness: 540, damping: 26, mass: 0.7 },
};

/** How far a press squashes (scaleX stretches, scaleY compresses). */
export const TAP_SQUASH = { scaleX: 1.06, scaleY: 0.88 } as const;
export const TAP_SQUASH_NIGHT = { scaleX: 1.03, scaleY: 0.94 } as const;
export const TAP_REST = { scaleX: 1, scaleY: 1 } as const;

export type MotionKind = "day" | "night" | "reduced";

export function pickSprings(kind: MotionKind): SpringSet | { tap: typeof INSTANT; release: typeof INSTANT; morph: typeof INSTANT; pop: typeof INSTANT } {
  if (kind === "reduced") {
    return { tap: INSTANT, release: INSTANT, morph: INSTANT, pop: INSTANT };
  }
  return kind === "night" ? nightSprings : springs;
}

export function pickSquash(kind: MotionKind): { scaleX: number; scaleY: number } {
  if (kind === "reduced") return TAP_REST;
  return kind === "night" ? TAP_SQUASH_NIGHT : TAP_SQUASH;
}

export function motionKind(opts: { reduced: boolean; night: boolean }): MotionKind {
  if (opts.reduced) return "reduced";
  return opts.night ? "night" : "day";
}
