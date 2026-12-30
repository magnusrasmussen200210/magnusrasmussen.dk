/**
 * Picks the pixel ratio from measured frame rate.
 *
 * Every step down is a trial: if the frame rate doesn't improve, resolution wasn't the
 * bottleneck, so the sharper picture comes back. Frame rates are judged against what the
 * browser allows: Low Power Mode and Chrome's Energy Saver cap every page at 30fps.
 * Once frames are smooth for a while it cautiously steps back up.
 */

const STEP = 0.25;
const WINDOW_SEC = 2;
const FULL_FPS = 60;
const SLOW_SHARE = 0.87;
const VERY_SLOW_SHARE = 0.47;
const SMOOTH_SHARE = 0.95;
const MIN_GAIN = 1.08;
const STARTUP_SETTLE_SEC = 2;
const CHANGE_SETTLE_SEC = 0.5;
const FIRST_RETRY_SEC = 20;
const FIRST_RAISE_SEC = 15;
const MAX_WAIT_SEC = 300;

export interface AdaptiveResolution {
  readonly dpr: number;
  /** True while frames stay slow and resolution has nothing left to give. */
  readonly struggling: boolean;
  /** Feed one frame duration in seconds. Returns true when `dpr` changed. */
  sample(frameSec: number): boolean;
  /** Update the limits (e.g. window moved to another display) while keeping any reduction. */
  setRange(min: number, max: number): void;
  /** Tell it how many frames per second the browser hands out at most. */
  setFrameCap(fps: number): void;
}

export function createAdaptiveResolution(initialMin: number, initialMax: number, start = initialMax): AdaptiveResolution {
  let max = initialMax;
  let min = initialMin;
  let dpr = start;
  let frameCap = FULL_FPS;

  let settle = STARTUP_SETTLE_SEC;
  let windowSec = 0;
  let windowFrames = 0;
  let slowWindows = 0;
  let struggling = false;

  let trial: { fromDpr: number; fromFps: number } | null = null;
  let retryIn = 0;
  let retryWait = FIRST_RETRY_SEC;

  let smoothSec = 0;
  let raiseWait = FIRST_RAISE_SEC;
  let sinceRaise = Infinity;

  function change(next: number): boolean {
    dpr = Math.min(max, Math.max(min, next));
    settle = CHANGE_SETTLE_SEC;
    slowWindows = 0;
    smoothSec = 0;
    return true;
  }

  function evaluate(fps: number): boolean {
    if (fps > frameCap * 1.1) frameCap = FULL_FPS; // the cap was lifted, e.g. plugged in again

    if (trial) {
      const { fromDpr, fromFps } = trial;
      trial = null;
      if (fps < fromFps * MIN_GAIN) {
        retryIn = retryWait;
        retryWait = Math.min(MAX_WAIT_SEC, retryWait * 2);
        return change(fromDpr);
      }
      retryWait = FIRST_RETRY_SEC;
      // It helped; if frames are still slow, keep going without waiting for confirmation
      slowWindows = 1;
    }

    if (fps < frameCap * SLOW_SHARE) {
      smoothSec = 0;
      slowWindows++;
      if (slowWindows < 2) return false;
      struggling = retryIn > 0 || dpr <= min;
      if (struggling) return false;
      // A recent raise caused this: wait longer before trying that again
      if (sinceRaise < 20) raiseWait = Math.min(MAX_WAIT_SEC, raiseWait * 2);
      trial = { fromDpr: dpr, fromFps: fps };
      return change(dpr - (fps < frameCap * VERY_SLOW_SHARE ? STEP * 2 : STEP));
    }

    slowWindows = 0;
    struggling = false;
    if (fps < frameCap * SMOOTH_SHARE) {
      smoothSec = 0;
      return false;
    }
    smoothSec += WINDOW_SEC;
    if (dpr >= max || smoothSec < raiseWait) return false;
    sinceRaise = 0;
    return change(dpr + STEP);
  }

  return {
    get dpr() {
      return dpr;
    },
    get struggling() {
      return struggling;
    },
    sample(frameSec) {
      // Tab switches and one-off stalls say nothing about steady performance
      if (frameSec <= 0 || frameSec > 0.4) return false;
      retryIn = Math.max(0, retryIn - frameSec);
      sinceRaise += frameSec;
      if (settle > 0) {
        settle -= frameSec;
        return false;
      }
      windowSec += frameSec;
      windowFrames++;
      if (windowSec < WINDOW_SEC) return false;
      const fps = windowFrames / windowSec;
      windowSec = 0;
      windowFrames = 0;
      return evaluate(fps);
    },
    setFrameCap(fps) {
      frameCap = Math.min(FULL_FPS, fps);
      struggling = false;
      slowWindows = 0;
    },
    setRange(nextMin, nextMax) {
      if (nextMin === min && nextMax === max) return;
      // An unfinished trial hasn't earned its reduction yet
      const reduction = max - (trial ? trial.fromDpr : dpr);
      max = nextMax;
      min = nextMin;
      trial = null;
      windowSec = 0;
      windowFrames = 0;
      change(max - reduction);
    }
  };
}
