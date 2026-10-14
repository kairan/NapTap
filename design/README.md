# Design

Throwaway visual work for the Daybook home. Nothing in this folder is wired into the Next.js app.

## Start here

Open these HTML files in a browser (double-click or `file://`). They are not served by `npm run dev`.

**Interactive mockups**

1. [`explore/index.html`](explore/index.html) — round 2 (B–F in rotation). Query flags: `?variant=D&state=awake` (`sleep` / `feed`). Round 1, including option A, is [`explore/round-1/index.html`](explore/round-1/index.html).
2. [`naptap-design-options.html`](naptap-design-options.html) — “Same jobs, five looks”: the current home beside Night ledger, Daylight paper, Live status, and Night book. These frames still show older placeholder chrome in places; the live app on `main` does not.
3. [`naptap-design-options-v1.html`](naptap-design-options-v1.html) — earlier comparison pass.

**Contact sheets** (static screenshots): [`explore/overview.html`](explore/overview.html) (round 2) and [`explore/round-1/overview.html`](explore/round-1/overview.html).

**Reference prints:** [`prints/`](prints/).

**PRDs** (product, not pixels)

- [`docs/prd/daybook-as-built.md`](../docs/prd/daybook-as-built.md) — what the app does on `main` today (`9ee2b8f`, after PR #6).
- [`docs/prd/daybook-redesign.md`](../docs/prd/daybook-redesign.md) — Sky home plus a Dia journal tab. Start from the as-built baseline. Estatísticas, Desenvolvimento, search, and the bell are **gone** on `main`; do not treat them as current chrome.

## Screenshots

[`explore/shoot.sh`](explore/shoot.sh) regenerates [`explore/shots/*.png`](explore/shots/) at 390×844 using Playwright’s `chrome-headless-shell`.

The script is **not** wired to this repo’s npm scripts. It looks in the usual Playwright caches (`~/Library/Caches/ms-playwright` on macOS, `~/.cache/ms-playwright` on Linux). If your binary lives elsewhere, set `CHROME_HEADLESS_SHELL`. Without that binary the script exits with an error instead of writing empty files.

Round 1 option B shots are the same bytes as round 2’s `B-*.png`. They live once under `explore/shots/`; the round-1 overview points at `../shots/B-*.png`.

## Fonts

The explore HTML loads Fraunces, Nunito, and Inter from Google Fonts. Offline `file://` review falls back to system fonts and will not match the checked-in PNGs. Online review is enough; the Next app does not use these stylesheets.
