---
name: NapTap
description: A baby-care log for one parent and one phone, under a sky that follows the hour.
# A mirror of the main roles in src/naptap/tokens.css, which is the source of truth. Each key here
# is a token's name without the --naptap- prefix; src/guards/design-doc.test.ts checks that every
# value matches tokens.css, so this block cannot drift.
colors:
  sky-dawn-1: "#1f2b63"
  sky-dawn-4: "#d49a8c"
  sky-day-1: "#25528f"
  sky-day-4: "#7fa9d8"
  sky-dusk-1: "#1c1d4a"
  sky-dusk-4: "#eb9f80"
  sky-night-1: "#03051a"
  sky-night-3: "#16163c"
  white: "#ffffff"
  white-a16: "rgba(255, 255, 255, 0.16)"
  ink: "#2b1f4d"
  moon: "#d9daf2"
  lavender-a16: "rgba(200, 196, 255, 0.16)"
  now: "#ffb08f"
  glass-a26: "rgba(28, 18, 52, 0.26)"
  glass-day-a50: "rgba(12, 34, 78, 0.5)"
  glass-dusk-a62: "rgba(18, 14, 52, 0.62)"
  glass-night-a68: "rgba(8, 10, 36, 0.68)"
  sleep: "oklch(0.72 0.16 145)"
  breast: "oklch(0.74 0.14 350)"
  medicine: "oklch(0.64 0.2 25)"
  diaper: "oklch(0.7 0.11 195)"
  health: "oklch(0.72 0.12 40)"
  sleep-nap: "oklch(0.8 0.1 295)"
  sleep-night: "oklch(0.78 0.1 245)"
  sleep-active: "oklch(0.9 0.11 295)"
typography:
  hero:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(32px, 11vw, 44px)"
    fontWeight: 250
    lineHeight: 1
  display:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.05
  heading:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.35
  meta:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.35
  chip:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.1
rounded:
  radius-12: "12px"
  radius-16: "16px"
  radius-22: "22px"
  radius-28: "28px"
  radius-34: "34px"
  radius-pill: "999px"
  radius-round: "50%"
spacing:
  space-4: "4px"
  space-8: "8px"
  space-12: "12px"
  space-16: "16px"
  space-24: "24px"
  dock-clearance: "92px"
components:
  button-secondary:
    backgroundColor: "{colors.white-a16}"
    textColor: "{colors.white}"
    rounded: "{rounded.radius-16}"
    height: "46px"
  button-primary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius-16}"
    height: "46px"
  activity-circle:
    backgroundColor: "{colors.glass-a26}"
    rounded: "{rounded.radius-round}"
    size: "48px"
  glass-card:
    backgroundColor: "{colors.glass-a26}"
    rounded: "{rounded.radius-22}"
  tab-bar:
    rounded: "{rounded.radius-28}"
  sheet:
    rounded: "{rounded.radius-34}"
    padding: "10px 16px 24px"
---

# Design System: NapTap

## Product

Values live in `src/naptap/tokens.css`; components and their states are on `/design`.
