import { averageSteps, createStepGlide } from './stepGlide';

const FRAME = 1000 / 60;

/** Runs the glide frame by frame; `goalAt(t)` is the goal at time t (ms). */
function run(goalAt: (t: number) => number, ms: number) {
  const glide = createStepGlide(goalAt(0));
  const values: number[] = [];
  for (let t = 0; t <= ms; t += FRAME) values.push(glide.step(t, goalAt(t)));
  return { glide, values };
}

const speeds = (values: number[]) => values.slice(1).map((v, i) => v - values[i]);

describe('averageSteps', () => {
  it('weights each value by how long it held', () => {
    const points = [
      { t: -Infinity, v: 0 },
      { t: 100, v: 100 },
    ];
    expect(averageSteps(points, 0, 200)).toBe(50);
    expect(averageSteps(points, 100, 200)).toBe(100);
  });
});

describe('createStepGlide', () => {
  it('glides one step evenly and settles on the goal', () => {
    const { glide, values } = run(t => (t < 50 ? 0 : 500), 1500);
    const v = speeds(values);

    // Never backwards, never a jump.
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...v)).toBeLessThan(30);
    // Speed eases in and out: no sudden change between frames.
    const jerks = v.slice(1).map((s, i) => Math.abs(s - v[i]));
    expect(Math.max(...jerks)).toBeLessThan(4);
    // Done in about a second (most of it in the first half).
    expect(values[Math.round(1200 / FRAME)]).toBe(500);
    expect(glide.settled).toBe(true);
  });

  it('keeps moving between the steps of a stream (no stop-and-go)', () => {
    // A streamed reply: one 24 px line every 400 ms for 4 s.
    const line = (t: number) => Math.floor(t / 400) * 24;
    const { values } = run(t => line(Math.min(t, 4000)), 4000);
    const v = speeds(values);

    // After the first lines, every frame moves.
    const steady = v.slice(Math.round(1200 / FRAME), Math.round(3900 / FRAME));
    expect(Math.min(...steady)).toBeGreaterThan(0.2);
    // And at an even pace: the fastest frame is not far above the slowest.
    expect(Math.max(...steady) / Math.min(...steady)).toBeLessThan(3);
  });

  it('shift moves the value and the motion along', () => {
    const glide = createStepGlide(0);
    glide.step(0, 0);
    glide.step(FRAME, 300);
    glide.step(2 * FRAME, 300);
    const before = glide.value;
    glide.shift(100);
    expect(glide.value).toBe(before + 100);
    // Still gliding toward the shifted goal, not jumping there.
    const next = glide.step(3 * FRAME, 400);
    expect(next).toBeGreaterThan(before + 100);
    expect(next).toBeLessThan(400);
  });

  it('reset stands still at the new value', () => {
    const glide = createStepGlide(0);
    glide.step(0, 500);
    glide.reset(200);
    expect(glide.value).toBe(200);
    expect(glide.step(FRAME, 200)).toBe(200);
    expect(glide.settled).toBe(true);
  });
});
