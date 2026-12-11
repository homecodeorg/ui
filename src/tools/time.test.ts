import Time from './time';

describe('time', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('after fires once and never uses animation frames', () => {
    const raf = jest.spyOn(window, 'requestAnimationFrame');
    const cb = jest.fn();

    Time.after(100, cb);
    jest.advanceTimersByTime(99);
    expect(cb).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(raf).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
    raf.mockRestore();
  });

  test('after can be cancelled', () => {
    const cb = jest.fn();
    const unsub = Time.after(100, cb);

    unsub();
    jest.advanceTimersByTime(200);
    expect(cb).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  test('every repeats until stopped, also from inside the callback', () => {
    let calls = 0;
    const unsub = Time.every(50, () => {
      calls += 1;
      if (calls === 3) unsub();
    });

    jest.advanceTimersByTime(500);
    expect(calls).toBe(3);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a throwing callback does not stop others', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const cb = jest.fn();

    Time.after(10, () => {
      throw new Error('boom');
    });
    Time.after(10, cb);
    jest.advanceTimersByTime(10);

    expect(cb).toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  test('create: after with the same callback replaces its timer; clear cancels', () => {
    const timers = Time.create();
    const cb = jest.fn();

    timers.after(100, cb);
    jest.advanceTimersByTime(50);
    timers.after(100, cb);
    jest.advanceTimersByTime(60);
    expect(cb).not.toHaveBeenCalled();
    jest.advanceTimersByTime(40);
    expect(cb).toHaveBeenCalledTimes(1);

    const other = jest.fn();
    timers.after(10, cb);
    timers.after(10, other);
    timers.clear();
    jest.advanceTimersByTime(100);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
});
