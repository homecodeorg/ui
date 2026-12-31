/**
 * Smooth motion toward a goal that changes in steps.
 *
 * Content grows in steps: a new message, a wrapped line of a streamed reply.
 * Easing toward each new goal separately makes the motion stop and start
 * again on every step. Instead the glide follows the average goal over the
 * last `window` seconds: averaging a staircase over about one step interval
 * turns it into a steady ramp, so a streamed reply moves at an even pace and
 * a single step becomes one even move. Two short smoothing stages after the
 * average round the ramp's corners, so speed changes ease in and out.
 *
 * Used by Scroll's `autoScroll` and by apps that glide content the same way
 * (e.g. rows of a short chat that does not scroll yet).
 */

// Shortest averaging window (s): a single step glides over about this long.
const MIN_WINDOW = 0.45;
const MAX_WINDOW = 1;
// Window length relative to the typical interval between steps.
const WINDOW_PER_INTERVAL = 1.4;
// Steps further apart than this (ms) are not one burst.
const BURST_GAP = 1500;
// Steps closer than this (ms) count as one (a row measured twice).
const MIN_STEP_INTERVAL = 80;
// Time constant (s) of the window length easing.
const WINDOW_TAU = 0.3;
// Time constant (s) of each of the two smoothing stages.
const SMOOTH_TAU = 0.09;
// Once the average has reached the goal, the rest (px) is finished at once:
// the smoothing tail would creep it in one-pixel steps a few frames apart.
const SETTLE_PX = 1.5;
const MAX_FRAME_DT = 1 / 30;

type GoalPoint = { t: number; v: number };

/** Time-weighted average of a step function over [from, to]. */
export function averageSteps(points: GoalPoint[], from: number, to: number) {
  if (to <= from) return points[points.length - 1].v;
  let sum = 0;
  // Before the first point the goal was the first point's value.
  if (points[0].t > from) {
    sum += points[0].v * (Math.min(points[0].t, to) - from);
  }
  for (let i = 0; i < points.length; i++) {
    const start = Math.max(points[i].t, from);
    const end = i + 1 < points.length ? Math.min(points[i + 1].t, to) : to;
    if (end > start) sum += points[i].v * (end - start);
  }
  return sum / (to - from);
}

export type StepGlide = {
  /** Current glided value. */
  readonly value: number;
  /** Stand still at `value`: no motion carried over. */
  reset: (value: number) => void;
  /** Move everything (value and goal history) by `delta`, keeping the motion. */
  shift: (delta: number) => void;
  /** Keep the value and history at or below `max` (the goal got smaller). */
  clampMax: (max: number) => void;
  /**
   * Advance to time `now` (ms, e.g. a requestAnimationFrame timestamp)
   * toward `goal`. Returns the new value.
   */
  step: (now: number, goal: number) => number;
  /** True once the value has reached the goal and nothing is left to glide. */
  readonly settled: boolean;
};

export function createStepGlide(initial = 0): StepGlide {
  let goal: GoalPoint[] = [{ t: -Infinity, v: initial }];
  let smooth1 = initial;
  let smooth2 = initial;
  let value = initial;
  let windowSec = MIN_WINDOW;
  let interval: number | null = null;
  let lastStepAt = -Infinity;
  let lastTime: number | null = null;
  let settled = true;

  const trackStep = (now: number) => {
    const gap = now - lastStepAt;
    if (gap < MIN_STEP_INTERVAL) return;
    if (gap <= BURST_GAP) {
      const seconds = gap / 1000;
      interval = interval === null ? seconds : interval + (seconds - interval) * 0.3;
    } else {
      interval = null;
    }
    lastStepAt = now;
  };

  return {
    get value() {
      return value;
    },
    get settled() {
      return settled;
    },
    reset(v) {
      goal = [{ t: -Infinity, v }];
      smooth1 = smooth2 = value = v;
      lastTime = null;
      settled = true;
    },
    shift(delta) {
      for (const point of goal) point.v += delta;
      smooth1 += delta;
      smooth2 += delta;
      value += delta;
    },
    clampMax(max) {
      for (const point of goal) point.v = Math.min(point.v, max);
      smooth1 = Math.min(smooth1, max);
      smooth2 = Math.min(smooth2, max);
      value = Math.min(value, max);
    },
    step(now, target) {
      const dt =
        lastTime === null ? 0 : Math.min(Math.max(now - lastTime, 0) / 1000, MAX_FRAME_DT);
      lastTime = now;

      if (goal[goal.length - 1].v !== target) {
        if (Math.abs(goal[goal.length - 1].v - target) >= 1) trackStep(now);
        goal.push({ t: now, v: target });
      }
      if (interval !== null && now - lastStepAt > BURST_GAP) interval = null;

      const targetWindow =
        interval === null
          ? MIN_WINDOW
          : Math.min(Math.max(interval * WINDOW_PER_INTERVAL, MIN_WINDOW), MAX_WINDOW);
      windowSec += (targetWindow - windowSec) * (1 - Math.exp(-dt / WINDOW_TAU));
      const windowMs = windowSec * 1000;

      // Keep one point from before the longest window.
      const keepFrom = now - MAX_WINDOW * 1000;
      while (goal.length > 1 && goal[1].t <= keepFrom) goal.shift();

      const average = averageSteps(goal, now - windowMs, now);
      const k = 1 - Math.exp(-dt / SMOOTH_TAU);
      smooth1 += (average - smooth1) * k;
      smooth2 += (smooth1 - smooth2) * k;
      value = smooth2;

      settled =
        Math.abs(target - value) < SETTLE_PX &&
        now - goal[goal.length - 1].t >= windowMs;
      if (settled) {
        goal = [{ t: -Infinity, v: target }];
        smooth1 = smooth2 = value = target;
      }
      return value;
    },
  };
}
