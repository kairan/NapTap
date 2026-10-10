import assert from "node:assert/strict";
import { test } from "vitest";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";

test("closeLogger dismisses an open confirm before discard or close", () => {
  const calls: string[] = [];
  closeLogger({
    confirmOpen: true,
    dismissConfirm: () => calls.push("dismiss"),
    dirty: true,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["dismiss"]);
});

test("closeLogger asks to discard when the logger is dirty", () => {
  const calls: string[] = [];
  closeLogger({
    confirmOpen: false,
    dismissConfirm: () => calls.push("dismiss"),
    dirty: true,
    askDiscard: () => calls.push("discard"),
    close: () => calls.push("close"),
  });
  assert.deepEqual(calls, ["discard"]);
});

test("closeLogger closes when nothing is pending", () => {
  const calls: string[] = [];
  closeLogger({
    confirmOpen: false,
    dismissConfirm: () => calls.push("dismiss"),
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
