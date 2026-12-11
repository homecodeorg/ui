import Time from 'uilib/tools/time';
import compare from 'compareq';
import { addUniq, spliceWhere } from './array';
import { pick } from './object';
import { isBrowser } from './env';

type Listener = (...args: any[]) => void;

const ITEMS = new Map();
const IS_NATIVE = isBrowser && 'ResizeObserver' in window;
const TIMEOUT = 500;
const SIZE_FIELDS = ['offsetWidth', 'offsetHeight'];

// Native observers, one per element, kept in a WeakMap keyed by the element.
// Nothing module-level holds the element, so one that is never unobserved can
// still be garbage collected once it is gone from the DOM and from React.
type NativeEntry = { observer: ResizeObserver; listeners: Listener[] };
const NATIVE = new WeakMap<Element, NativeEntry>();

function check() {
  ITEMS.forEach((item, elem) => {
    const { sizes, listeners } = item;
    const newSizes = pick(elem, SIZE_FIELDS);

    if (!compare(newSizes, sizes)) {
      item.sizes = newSizes;
      listeners.forEach(cb => cb(newSizes, elem));
    }
  });

  run();
}

function run() {
  if (ITEMS.size > 0) Time.after(TIMEOUT, check);
}

export function observe(elem, cb: Listener) {
  if (!elem) {
    console.warn('ResizeObserver: elem is not defined');
    return;
  }

  if (IS_NATIVE) {
    const entry = NATIVE.get(elem);

    if (entry) {
      addUniq(entry.listeners, cb);
      return;
    }

    const listeners: Listener[] = [cb];
    const observer = new ResizeObserver((entries, obs) => {
      // Copy: a listener may unobserve while we iterate.
      listeners.slice().forEach(fn => fn(entries, obs));
    });

    NATIVE.set(elem, { observer, listeners });
    observer.observe(elem);
    return;
  }

  const data = ITEMS.get(elem);

  if (data) {
    addUniq(data.listeners, cb);
    return;
  }

  ITEMS.set(elem, {
    sizes: pick(elem, SIZE_FIELDS),
    listeners: [cb],
  });

  if (ITEMS.size === 1) run();
}

/**
 * Stops calling `cb` on `elem` resizes. Without `cb`, removes every listener
 * of `elem`. Pass the element itself, not a ref that may already be null.
 */
export function unobserve(elem, cb?: Listener) {
  if (!elem) return;

  if (IS_NATIVE) {
    const entry = NATIVE.get(elem);
    if (!entry) return;

    if (cb) spliceWhere(entry.listeners, cb);
    if (cb && entry.listeners.length > 0) return;

    NATIVE.delete(elem);
    entry.observer.disconnect();
    return;
  }

  const data = ITEMS.get(elem);

  if (!data) return;

  if (!cb || (data.listeners.length === 1 && data.listeners[0] === cb)) {
    ITEMS.delete(elem);
    return;
  }

  spliceWhere(data.listeners, cb);
}
