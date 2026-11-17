import assert from "node:assert/strict";
import { test } from "vitest";
import { afterSuccessfulSave, backStep } from "./logger-close.ts";

test("Back answers an open question with no before it asks about changes or closes", () => {
  for (const confirm of ["other", "delete", "discard"] as const) {
    assert.equal(backStep(confirm, true), "dismiss", confirm);
    assert.equal(backStep(confirm, false), "dismiss", confirm);
  }
});

test("Back asks before unsaved changes are lost, and closes when nothing is pending", () => {
  assert.equal(backStep(null, true), "ask-discard");
  assert.equal(backStep(null, false), "close");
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
