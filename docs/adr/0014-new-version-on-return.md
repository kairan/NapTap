---
status: accepted
date: 2027-01-01
---

# A new version loads when the parent comes back to the app

**Decision.** Each build carries its Vercel deployment id, and `/version` answers the id of the deployment that is live. When the app is shown again, it asks. If the ids differ, the page reloads by itself, with no question and no notice, but only when nothing would be lost: on Hoje or Dia, with no form open, no past day being read, no day being tried, nothing unsaved, nothing held over the screens (the assistant key shown once, a call still out, a failure or notice not yet read), and before the parent touches the screen. Otherwise it does nothing and asks again on the next return.

## Context

An app installed on the home screen stays in memory for days. NapTap is one page that never navigates, and its service worker caches nothing (ADR 0012), so nothing ever loaded the page again: a parent had to close the app and open it to get a new version.

## Considered

- **A service worker that precaches the app and takes over on update.** It brings a cache that can hold an old version, for a problem that is not one of caching.
- **A "new version" button.** It asks the parent, often one-handed at night, to do what the app can do.
- **Reloading when the app is hidden.** iOS can freeze the page halfway, and the parent comes back to a blank screen.

## Consequences

- A phone that runs a version from before this one needs one last close and open.
- A reload opens Hoje, so a parent who left the app on Dia comes back to Hoje once per version.
- A window that stays in view and is never hidden keeps its version until it is hidden and shown, or reloaded.
- State that a reload would lose must be known to `nothingToLose`, and state kept in a provider over the screens to `holdsAbove` (both in `src/version/version.ts`).
- An address typed on Conta and left there unsent is typed again. Holding a version back for it would hold it back until the app is closed.
- `/version` answers JSON and the app follows no redirect, so a sign-in or Wi-Fi page is never taken for a version.
- The id needs Vercel's system environment variables exposed to the build (the default). Without them every build says `local` and no reload happens.
