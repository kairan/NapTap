import Animation from "happy-dom/lib/animation/Animation.js";
import { MotionGlobalConfig } from "motion/react";

// Tests do not need the spring to run; skipping keeps happy-dom from starting
// WAAPI playback. Cancel still happens on unmount, so catch AbortError below.
MotionGlobalConfig.skipAnimations = true;

const original = Animation.prototype.cancel;
Animation.prototype.cancel = function cancel() {
  this.finished.catch(() => {});
  return original.call(this);
};
