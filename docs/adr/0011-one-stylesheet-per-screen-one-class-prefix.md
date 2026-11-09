---
status: accepted
date: 2026-11-09
---

# One stylesheet per screen, and one class prefix

**Decision.** Each screen folder has its own stylesheet (`today/today.css`, `day/day.css`, `logger/logger.css`, `event-type/event-type.css`, `routine/routine.css`, `account/account.css`). Widgets that more than one screen uses go in `ui/ui.css`. The root, the skies and the nav go in `shell.css`, and the high-contrast overrides in `contrast.css`. Every class starts with `naptap-` followed by a word, not a code: `naptap-edit-save`, not `sky-ed-save`. The one exception is the classes that paint the sky itself (`.sky` and the four skies, `sky-stars`, `sky-sun`, the `sky-arc-*` of Hoje's arc, and the `sky-theme-*` picker on Conta), which keep `sky-` because that is what the glossary means by Sky.

## Context

`sky.css` had grown to 4,118 lines for every screen, beside `naptap.css` (521). Its 294 classes used `sky-` to mean "any class", which says nothing in a codebase whose glossary uses Sky for the background. Many were two-letter codes (`sky-ed`, `sky-et`, `sky-wk`, `sky-q`, `sky-b`, `sky-k`, `sky-ea`, `sky-c`) that a reader had to look up. `naptap-` was a second prefix for the same role. The decision that `sky-*` stayed lived only in a comment in `src/guards/shape.test.ts`.

## How the cascade is kept

- `src/app/layout.tsx` imports the stylesheets in one fixed order: shell, ui, the screens, contrast. `src/naptap/stylesheets.ts` lists the same order, and the tests read the CSS through it. `src/guards/stylesheets.test.ts` fails when the two differ.
- A rule goes to the folder whose code uses its classes. A selector list that names two screens' classes is split into one rule per screen, which means the same thing. Within a file, rules keep their original order.
- The split was checked for every pair of rules whose order changed: none of them could set one property on one element at equal specificity. The screens were compared pixel for pixel against the old build in all four skies, with and without high contrast.

## Consequences

- **The guard.** `src/guards/stylesheets.test.ts` refuses any class outside `naptap-<word>`, the sky's own classes, the state classes (`is-*`, `from-edge`, `to-edge`) and the motion pieces from `src/motion` (`log-*`).
- **What did not move.** Element ids and test ids (`sky-orb-sleep`, `sky-cloud-email`) are not classes and keep their names. So do the file names `ui/sky-form-link.tsx` and `ui/sky-drum-body.tsx`.
- **Order matters.** A new stylesheet goes into both `layout.tsx` and `STYLESHEETS`, at the same place. A rule that must beat another screen's rule at equal specificity has to load after it, so it belongs in a later file or needs a more specific selector.
