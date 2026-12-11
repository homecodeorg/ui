export function getLastIndex(
  scrollTop,
  clientHeight,
  itemHeight,
  overlapCount,
  totalCount
) {
  return Math.min(
    totalCount - 1,
    Math.floor((scrollTop + clientHeight) / itemHeight + overlapCount)
  );
}

// Returns indexes of first and last items to be rendered
export function getIndexes({
  scrollTop,
  clientHeight,
  itemHeight,
  itemsCount,
  totalCount,
  overlapCount,
}) {
  const first = Math.max(0, Math.floor(scrollTop / itemHeight - overlapCount));
  const last = Math.min(
    Math.max(first, itemsCount + overlapCount - 1),
    getLastIndex(scrollTop, clientHeight, itemHeight, overlapCount, totalCount)
  );

  return { first, last };
}

// getIndexes for rows of different heights; scrollTop is from the first row
export function getDynamicIndexes({
  heights,
  scrollTop,
  clientHeight,
  itemsCount,
  totalCount,
  overlapCount,
}: {
  heights: HeightsCache;
  scrollTop: number;
  clientHeight: number;
  itemsCount: number;
  totalCount: number;
  overlapCount: number;
}) {
  const top = Math.max(0, scrollTop);
  const first = Math.max(0, heights.indexAt(top) - overlapCount);
  const lastVisible = heights.indexAt(top + clientHeight);
  const last = Math.min(
    totalCount - 1,
    Math.max(first, itemsCount + overlapCount - 1),
    lastVisible + overlapCount
  );

  return { first: Math.min(first, Math.max(0, last)), last };
}

export function getHeight({
  itemsCount,
  itemHeight,
  offsetBefore = 0,
  offsetAfter = 0,
}) {
  return itemsCount * itemHeight + offsetBefore + offsetAfter;
}

export type ItemKey = string | number;

const defaultGetKey = (index: number): ItemKey => index;

/**
 * Row heights for lists whose rows differ in height.
 *
 * Measured heights are kept by row key, so they survive rows moving to other
 * indexes (a page prepended above). Rows not measured yet count at
 * `defaultHeight`. Offsets are a prefix sum that is rebuilt lazily from the
 * first changed row, so lookups stay cheap for thousands of rows.
 */
export class HeightsCache {
  defaultHeight: number;
  getKey: (index: number) => ItemKey;
  count = 0;

  private sizes = new Map<ItemKey, number>();
  // offsets[i] = top of row i; offsets[count] = total height
  private offsets = new Float64Array(64);
  // offsets[0..validTo] are up to date
  private validTo = 0;

  constructor(defaultHeight: number, getKey?: (index: number) => ItemKey) {
    this.defaultHeight = defaultHeight;
    this.getKey = getKey || defaultGetKey;
  }

  /** Call on every render; cheap when nothing changed. */
  sync(
    count: number,
    defaultHeight: number,
    getKey?: (index: number) => ItemKey
  ) {
    const key = getKey || defaultGetKey;

    if (key !== this.getKey) {
      this.getKey = key;
      this.validTo = 0;
    }
    if (defaultHeight !== this.defaultHeight) {
      this.defaultHeight = defaultHeight;
      this.validTo = 0;
    }
    if (count !== this.count) {
      if (count + 1 > this.offsets.length) {
        let size = this.offsets.length;
        while (size < count + 1) size *= 2;
        const next = new Float64Array(size);
        next.set(this.offsets.subarray(0, this.validTo + 1));
        this.offsets = next;
      }
      this.count = count;
      this.validTo = Math.min(this.validTo, count);
    }
  }

  /** Rows may have moved to other indexes (keys reordered). */
  invalidate() {
    this.validTo = 0;
  }

  heightOf(index: number) {
    return this.sizes.get(this.getKey(index)) ?? this.defaultHeight;
  }

  /** Returns true when the height changed. */
  set(index: number, height: number) {
    const key = this.getKey(index);
    const prev = this.sizes.get(key);

    if (prev === height) return false;
    this.sizes.set(key, height);
    if (index < this.validTo) this.validTo = index;
    return (prev ?? this.defaultHeight) !== height;
  }

  private ensure(upTo: number) {
    const to = Math.min(upTo, this.count);

    if (this.validTo >= to) return;
    for (let i = this.validTo; i < to; i++) {
      this.offsets[i + 1] = this.offsets[i] + this.heightOf(i);
    }
    this.validTo = to;
  }

  /** Top of row `index` (index === count gives the total height). */
  offset(index: number) {
    const i = Math.max(0, Math.min(index, this.count));

    this.ensure(i);
    return this.offsets[i];
  }

  total(count = this.count) {
    return this.offset(count);
  }

  /** Index of the row at `y` px from the top of the first row. */
  indexAt(y: number) {
    if (this.count === 0) return 0;

    this.ensure(this.count);

    let lo = 0;
    let hi = this.count - 1;

    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.offsets[mid] <= y) lo = mid;
      else hi = mid - 1;
    }

    return lo;
  }

  /** Index of the row with `key`, or -1. O(count). */
  indexOfKey(key: ItemKey) {
    for (let i = 0; i < this.count; i++) {
      if (this.getKey(i) === key) return i;
    }
    return -1;
  }
}
