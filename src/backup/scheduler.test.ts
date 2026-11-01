import assert from "node:assert/strict";
import { test } from "vitest";
import { createUploadScheduler } from "./scheduler.ts";

function fakeTimers() {
  let now = 0;
  const queue: { at: number; run: () => void; id: number }[] = [];
  let next = 1;
  return {
    timers: {
      setTimeout(run: () => void, ms: number) {
        const id = next++;
        queue.push({ at: now + ms, run, id });
        return id;
      },
      clearTimeout(handle: unknown) {
        const index = queue.findIndex((item) => item.id === handle);
        if (index >= 0) queue.splice(index, 1);
      },
    },
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        queue.sort((a, b) => a.at - b.at);
        const due = queue[0];
        if (!due || due.at > end) break;
        queue.shift();
        now = due.at;
        due.run();
        await Promise.resolve();
      }
      now = end;
    },
  };
}

test("uploads as soon as the log changes, with the changes of one tick in one upload", async () => {
  const fake = fakeTimers();
  let runs = 0;
  const scheduler = createUploadScheduler(async () => void (runs += 1), fake.timers);
  scheduler.changed();
  scheduler.changed();
  assert.equal(runs, 0);
  await fake.advance(0);
  assert.equal(runs, 1);
});

test("has no minimum gap: each later change uploads at once", async () => {
  const fake = fakeTimers();
  let runs = 0;
  const scheduler = createUploadScheduler(async () => void (runs += 1), fake.timers);
  scheduler.changed();
  await fake.advance(0);
  scheduler.changed();
  await fake.advance(0);
  scheduler.changed();
  await fake.advance(0);
  assert.equal(runs, 3);
});

test("a burst of changes while an upload is out sends one more, not one each", async () => {
  const fake = fakeTimers();
  let runs = 0;
  let release: () => void = () => undefined;
  const scheduler = createUploadScheduler(async () => {
    runs += 1;
    await new Promise<void>((resolve) => (release = resolve));
  }, fake.timers);
  scheduler.changed();
  await fake.advance(0);
  assert.equal(runs, 1);
  for (let i = 0; i < 5; i++) {
    scheduler.changed();
    await fake.advance(0);
  }
  assert.equal(runs, 1);
  release();
  await Promise.resolve();
  await Promise.resolve();
  await fake.advance(0);
  assert.equal(runs, 2);
  release();
  await Promise.resolve();
  await Promise.resolve();
  await fake.advance(0);
  assert.equal(runs, 2);
});

test("coming back to the foreground uploads at once and cancels the wait", async () => {
  const fake = fakeTimers();
  let runs = 0;
  const scheduler = createUploadScheduler(async () => void (runs += 1), fake.timers);
  scheduler.changed();
  scheduler.foreground();
  await Promise.resolve();
  assert.equal(runs, 1);
  await fake.advance(60_000);
  assert.equal(runs, 1);
});

test("a run never overlaps another, and a change during a run schedules the next", async () => {
  const fake = fakeTimers();
  let runs = 0;
  let release: () => void = () => undefined;
  const scheduler = createUploadScheduler(async () => {
    runs += 1;
    await new Promise<void>((resolve) => (release = resolve));
  }, fake.timers);
  scheduler.foreground();
  scheduler.foreground();
  assert.equal(runs, 1);
  release();
  await Promise.resolve();
  await Promise.resolve();
  await fake.advance(70_000);
  assert.equal(runs, 2);
});

test("stop cancels a waiting upload", async () => {
  const fake = fakeTimers();
  let runs = 0;
  const scheduler = createUploadScheduler(async () => void (runs += 1), fake.timers);
  scheduler.changed();
  scheduler.stop();
  await fake.advance(120_000);
  assert.equal(runs, 0);
});
