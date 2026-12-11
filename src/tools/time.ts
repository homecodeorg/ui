/**
 * Timers with the `timen` API, scheduled with `setTimeout`.
 *
 * `timen` polls with `requestAnimationFrame` every frame while any timer is
 * pending, so a single long timer (or a forgotten `every`) keeps the main
 * thread busy at 60 fps. Here every timer is its own `setTimeout`, so an idle
 * page does no work between timers. Only `tick` runs every frame, as asked.
 */

export type Unsubscribe = () => void;
type Callback = () => void;

function safeCall(cb: Callback) {
  try {
    cb();
  } catch (e) {
    // Same as timen: one failing callback never breaks the others.
    console.error(e);
  }
}

/** Calls `cb` once after `ms`. Same as `setTimeout`. */
export function after(ms: number, cb: Callback): Unsubscribe {
  let id: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    id = null;
    safeCall(cb);
  }, Math.max(0, ms));

  return () => {
    if (id !== null) clearTimeout(id);
    id = null;
  };
}

/** Calls `cb` once at the `timestamp` (ms since epoch). */
export function at(timestamp: number, cb: Callback): Unsubscribe {
  return after(timestamp - Date.now(), cb);
}

/** Calls `cb` every `ms`, first time after `ms`. Same as `setInterval`. */
export function every(ms: number, cb: Callback): Unsubscribe {
  let stopped = false;
  let unsub: Unsubscribe = () => {};

  const schedule = () => {
    unsub = after(ms, () => {
      if (stopped) return;
      safeCall(cb);
      if (!stopped) schedule();
    });
  };

  schedule();

  return () => {
    stopped = true;
    unsub();
  };
}

const raf: (cb: () => void) => any =
  typeof requestAnimationFrame === 'function'
    ? cb => requestAnimationFrame(cb)
    : cb => setTimeout(cb, 16);
const caf: (id: any) => void =
  typeof cancelAnimationFrame === 'function'
    ? id => cancelAnimationFrame(id)
    : id => clearTimeout(id);

/** Calls `cb` every animation frame until unsubscribed. */
export function tick(cb: Callback): Unsubscribe {
  let id: any = null;
  let stopped = false;

  const loop = () => {
    if (stopped) return;
    safeCall(cb);
    if (!stopped) id = raf(loop);
  };

  id = raf(loop);

  return () => {
    stopped = true;
    if (id !== null) caf(id);
    id = null;
  };
}

/** Calls `cb` once on the next macrotask. */
export function nextTick(cb: Callback): Unsubscribe {
  return after(1, cb);
}

/**
 * A timer scope. `after` with the same callback replaces its previous timer;
 * `clear()` cancels one callback's timer, or all of them.
 */
export function create() {
  const timers = new Map<Callback, Unsubscribe>();

  return {
    after(ms: number, cb: Callback): Unsubscribe {
      timers.get(cb)?.();

      const unsub = after(ms, () => {
        timers.delete(cb);
        cb();
      });

      timers.set(cb, unsub);

      return () => {
        unsub();
        if (timers.get(cb) === unsub) timers.delete(cb);
      };
    },
    clear(cb?: Callback) {
      if (cb) {
        timers.get(cb)?.();
        timers.delete(cb);
        return;
      }

      timers.forEach(unsub => unsub());
      timers.clear();
    },
  };
}

const Time = { after, at, every, tick, nextTick, create };

export default Time;
