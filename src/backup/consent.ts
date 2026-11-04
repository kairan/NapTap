/**
 * The version of the privacy note (/privacidade, `privacy-note.ts`) a parent agrees to before
 * signing in. The sign-in form sends the version it showed, and the server refuses any other, so a
 * tab that still shows an older note cannot record consent to a note that has since changed. Change
 * it with the note: every edit of the note that changes what is stored, where, or for how long.
 */
export const CONSENT_VERSION = "2026-11-04";
