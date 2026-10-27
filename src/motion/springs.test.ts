import assert from "node:assert/strict";
import { test } from "vitest";
import {
  INSTANT,
  motionKind,
  nightSprings,
  pickSprings,
  pickSquash,
  springs,
  TAP_REST,
  TAP_SQUASH,
  TAP_SQUASH_NIGHT,
} from "./springs.ts";

function dampingRatio(s: { stiffness: number; damping: number; mass: number }): number {
  return s.damping / (2 * Math.sqrt(s.stiffness * s.mass));
}

function settleMs(s: { stiffness: number; damping: number; mass: number }): number {
  const omega = Math.sqrt(s.stiffness / s.mass);
  const zeta = dampingRatio(s);
  return (3 / (zeta * omega)) * 1000;
}

test("day springs are bouncy (underdamped) and settle inside 150–350 ms", () => {
  for (const name of ["tap", "release", "morph", "pop"] as const) {
    const spring = springs[name];
    assert.equal(spring.type, "spring");
    assert.ok(dampingRatio(spring) < 1, `${name} should bounce`);
    const ms = settleMs(spring);
    assert.ok(ms >= 150 && ms <= 350, `${name} settle ${ms.toFixed(0)} ms`);
  }
});

test("night springs damp harder than day, still inside 150–350 ms", () => {
  for (const name of ["tap", "release", "morph", "pop"] as const) {
    assert.ok(
      nightSprings[name].damping > springs[name].damping,
      `${name} night damping`,
    );
    const ms = settleMs(nightSprings[name]);
    assert.ok(ms >= 150 && ms <= 350, `${name} night settle ${ms.toFixed(0)} ms`);
  }
  assert.ok(TAP_SQUASH_NIGHT.scaleY > TAP_SQUASH.scaleY);
  assert.ok(TAP_SQUASH_NIGHT.scaleX < TAP_SQUASH.scaleX);
});

test("reduced motion is instant and does not squash", () => {
  assert.equal(motionKind({ reduced: true, night: true }), "reduced");
  assert.equal(motionKind({ reduced: false, night: true }), "night");
  assert.equal(motionKind({ reduced: false, night: false }), "day");
  const reduced = pickSprings("reduced");
  assert.deepEqual(reduced.tap, INSTANT);
  assert.deepEqual(reduced.release, INSTANT);
  assert.deepEqual(reduced.morph, INSTANT);
  assert.deepEqual(reduced.pop, INSTANT);
  assert.deepEqual(pickSquash("reduced"), TAP_REST);
});
