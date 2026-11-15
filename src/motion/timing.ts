/**
 * How long a closing logger page stays mounted: its .naptap-sheet-out animation, which reads
 * --naptap-duration-200 in tokens.css. src/guards/tokens.test.ts keeps the two the same, so the
 * page is never cut off mid-slide or left on screen after it.
 */
export const SHEET_EXIT_MS = 200;
