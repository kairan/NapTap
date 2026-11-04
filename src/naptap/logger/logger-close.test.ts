import assert from "node:assert/strict";
import { test } from "vitest";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";

test("closeLogger dismisses an open confirm before discard or close", () => {
  const calls: string[] = [];
  closeLogger({
    confirms: [{ open: true, dismiss: () => calls.push("dismiss") }],
    dirty: true,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["dismiss"]);
});

test("closeLogger dismisses an already-open discard instead of asking again", () => {
  const calls: string[] = [];
  closeLogger({
    confirms: [
      { open: false, dismiss: () => calls.push("delete") },
      { open: true, dismiss: () => calls.push("dismiss-discard") },
    ],
    dirty: true,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["dismiss-discard"]);
});

test("closeLogger dismisses delete before an open discard", () => {
  const calls: string[] = [];
  closeLogger({
    confirms: [
      { open: true, dismiss: () => calls.push("delete") },
      { open: true, dismiss: () => calls.push("dismiss-discard") },
    ],
    dirty: true,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["delete"]);
});

test("closeLogger asks to discard when the logger is dirty", () => {
  const calls: string[] = [];
  closeLogger({
    confirms: [{ open: false, dismiss: () => calls.push("dismiss") }],
    dirty: true,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["discard"]);
});

test("closeLogger closes when nothing is pending", () => {
  const calls: string[] = [];
  closeLogger({
    confirms: [{ open: false, dismiss: () => calls.push("dismiss") }],
    dirty: false,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["close"]);
});

test("afterSuccessfulSave runs the follow-up only when the save succeeded", () => {
  let ran = false;
  afterSuccessfulSave(false, () => {
    ran = true;
  });
  assert.equal(ran, false);
  afterSuccessfulSave(true, () => {
    ran = true;
  });
  assert.equal(ran, true);
});
