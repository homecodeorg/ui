import type { Mode } from './Draggable.types';

export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };
export type Axis = 'x' | 'y' | 'grid';

const EPS = 1;

const right = (r: Rect) => r.left + r.width;
const bottom = (r: Rect) => r.top + r.height;

const contains = (r: Rect, { x, y }: Point) =>
  x >= r.left && x <= right(r) && y >= r.top && y <= bottom(r);

export const isSameOrder = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

export const isReordered = (a: string[], b: string[]) => {
  if (a.length !== b.length || isSameOrder(a, b)) return false;
  const ids = new Set(a);
  return b.every(id => ids.has(id));
};

/** How the slots are laid out: a column, a row, or a wrapped grid. */
export function getAxis(slots: Rect[]): Axis {
  const follows = (isAfter: (prev: Rect, next: Rect) => boolean) =>
    slots.every((slot, i) => !i || isAfter(slots[i - 1], slot));

  if (follows((prev, next) => next.top >= bottom(prev) - EPS)) return 'y';
  if (follows((prev, next) => next.left >= right(prev) - EPS)) return 'x';
  return 'grid';
}

export function reorder<T>(items: T[], from: number, to: number, mode: Mode) {
  const next = [...items];

  if (mode === 'push') next.splice(to, 0, ...next.splice(from, 1));
  else [next[from], next[to]] = [next[to], next[from]];

  return next;
}

/**
 * Where each item goes when they stand in `order` (indexes of `slots`).
 * In a column or a row the items keep their own sizes and the gaps between.
 */
export function getPositions(slots: Rect[], order: number[], axis: Axis) {
  const positions: Point[] = [];

  if (axis === 'grid') {
    order.forEach((index, place) => {
      positions[index] = { x: slots[place].left, y: slots[place].top };
    });
    return positions;
  }

  const isY = axis === 'y';
  let cursor = isY ? slots[0].top : slots[0].left;

  order.forEach((index, place) => {
    const slot = slots[index];
    const next = slots[place + 1];

    positions[index] = isY
      ? { x: slot.left, y: cursor }
      : { x: cursor, y: slot.top };
    cursor += isY ? slot.height : slot.width;

    if (next)
      cursor += isY
        ? next.top - bottom(slots[place])
        : next.left - right(slots[place]);
  });

  return positions;
}

type TargetParams = {
  slots: Rect[];
  from: number;
  // the place it is over now
  current: number;
  // where the dragged item is drawn
  dragged: Rect;
  pointer: Point;
  axis: Axis;
  mode: Mode;
};

/**
 * The place the dragged item is over. It is decided from the slots, which don't
 * move while dragging, so items on their way can't flip it back and forth.
 */
export function getTarget(params: TargetParams): number {
  const { slots, from, current, dragged, pointer, axis, mode } = params;

  if (mode === 'push' && axis !== 'grid') {
    const isY = axis === 'y';
    const start = isY ? dragged.top : dragged.left;
    const end = start + (isY ? dragged.height : dragged.width);
    const middle = ({ left, top, width, height }: Rect) =>
      isY ? top + height / 2 : left + width / 2;

    for (let i = 0; i < from; i++) if (start < middle(slots[i])) return i;
    for (let i = slots.length - 1; i > from; i--)
      if (end > middle(slots[i])) return i;
    return from;
  }

  const over = slots.findIndex(slot => contains(slot, pointer));

  if (over >= 0) return over;

  // In a gap between the items it stays where it was, outside of the list it
  // goes back home.
  const left = Math.min(...slots.map(slot => slot.left));
  const top = Math.min(...slots.map(slot => slot.top));
  const list = {
    left,
    top,
    width: Math.max(...slots.map(right)) - left,
    height: Math.max(...slots.map(bottom)) - top,
  };

  return contains(list, pointer) ? current : from;
}
