import React, { createRef } from 'react';
import { act, fireEvent, render } from '@testing-library/react';

import { HeightsCache, getDynamicIndexes } from './Virtualized.helpers';
import List from './List/List';

describe('HeightsCache', () => {
  test('counts unmeasured rows at the default height', () => {
    const h = new HeightsCache(20);
    h.sync(10, 20);
    expect(h.offset(3)).toBe(60);
    expect(h.total()).toBe(200);
    expect(h.indexAt(59)).toBe(2);
    expect(h.indexAt(60)).toBe(3);
    expect(h.indexAt(10_000)).toBe(9);
  });

  test('measured heights move the rows below', () => {
    const h = new HeightsCache(20);
    h.sync(10, 20);
    expect(h.offset(5)).toBe(100);
    expect(h.set(2, 50)).toBe(true);
    expect(h.set(2, 50)).toBe(false);
    expect(h.offset(2)).toBe(40);
    expect(h.offset(3)).toBe(90);
    expect(h.total()).toBe(230);
    expect(h.indexAt(89)).toBe(2);
  });

  test('keeps heights by key when rows are prepended', () => {
    let keys = ['a', 'b', 'c'];
    const getKey = (i: number) => keys[i];
    const h = new HeightsCache(10, getKey);
    h.sync(3, 10, getKey);
    h.set(0, 30); // a
    h.set(2, 50); // c
    expect(h.total()).toBe(90);

    keys = ['x', 'y', 'a', 'b', 'c'];
    h.sync(5, 10, getKey);
    h.invalidate();
    expect(h.indexOfKey('a')).toBe(2);
    expect(h.offset(2)).toBe(20);
    expect(h.offset(4)).toBe(60);
    expect(h.total()).toBe(110);
  });

  test('grows past its initial capacity', () => {
    const h = new HeightsCache(5);
    h.sync(10, 5);
    expect(h.total()).toBe(50);
    h.sync(5000, 5);
    h.set(4999, 105);
    expect(h.total()).toBe(5000 * 5 + 100);
    expect(h.indexAt(4999 * 5)).toBe(4999);
  });

  test('getDynamicIndexes adds the overlap around the viewport', () => {
    const heights = new HeightsCache(20);
    heights.sync(100, 20);
    expect(
      getDynamicIndexes({
        heights,
        scrollTop: 400,
        clientHeight: 100,
        itemsCount: 100,
        totalCount: 100,
        overlapCount: 2,
      })
    ).toEqual({ first: 18, last: 27 });
  });
});

describe('VirtualizedList dynamicHeight', () => {
  let observers: { cb: ResizeObserverCallback; elems: Set<Element> }[];
  const OriginalRO = global.ResizeObserver;
  const descriptors = {} as Record<string, PropertyDescriptor | undefined>;

  beforeEach(() => {
    observers = [];
    // @ts-ignore
    global.ResizeObserver = class {
      record: { cb: ResizeObserverCallback; elems: Set<Element> };
      constructor(cb) {
        this.record = { cb, elems: new Set() };
        observers.push(this.record);
      }
      observe(el) {
        this.record.elems.add(el);
      }
      unobserve(el) {
        this.record.elems.delete(el);
      }
      disconnect() {
        this.record.elems.clear();
      }
    };

    ['clientHeight', 'scrollHeight', 'scrollTop'].forEach(key => {
      descriptors[key] = Object.getOwnPropertyDescriptor(
        Element.prototype,
        key
      );
    });
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get: () => 100,
    });
    Object.defineProperty(Element.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return parseFloat(this.firstElementChild?.style?.height) || 0;
      },
    });
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get() {
        return this._scrollTop || 0;
      },
      set(v) {
        this._scrollTop = v;
      },
    });
  });

  afterEach(() => {
    global.ResizeObserver = OriginalRO;
    Object.entries(descriptors).forEach(([key, d]) => {
      if (d) Object.defineProperty(Element.prototype, key, d);
      else delete Element.prototype[key];
    });
  });

  // reports measured heights for the rendered rows
  function measure(heightOf: (index: number) => number) {
    const { cb, elems } = observers[0];
    const entries = [...elems].map(target => {
      const index = Number((target as HTMLElement).dataset.index);
      return {
        target,
        borderBoxSize: [{ blockSize: heightOf(index), inlineSize: 100 }],
      } as unknown as ResizeObserverEntry;
    });
    act(() => cb(entries, observers[0] as any));
  }

  const renderList = (props = {}) => {
    const ref = createRef<List>();
    const utils = render(
      <List
        ref={ref}
        dynamicHeight
        itemHeight={20}
        itemsCount={100}
        totalCount={100}
        overlapCount={2}
        renderItem={({ key }) => <p key={key}>row {key}</p>}
        {...props}
      />
    );
    const rows = () =>
      [...utils.container.querySelectorAll('[data-index]')] as HTMLElement[];
    return { ...utils, ref, rows };
  };

  test('places rows at measured offsets and grows the list', () => {
    const { rows, container } = renderList();

    expect(rows().length).toBeGreaterThan(0);
    expect(rows()[1].style.top).toBe('20px');

    const measured = rows().length;
    measure(i => (i % 2 ? 40 : 30));

    expect(rows()[1].style.top).toBe('30px');
    expect(rows()[2].style.top).toBe('70px');
    // gap holds the full list height: measured rows + the rest at default
    const gap = container.querySelector('.gap') as HTMLElement;
    expect(parseFloat(gap.style.height)).toBe(
      Math.ceil(measured / 2) * 30 +
        Math.floor(measured / 2) * 40 +
        (100 - measured) * 20
    );
  });

  test('keeps the row at the viewport top in place as rows above measure', () => {
    const { ref } = renderList();

    act(() => ref.current!.scrollToIndex(30, 5));
    const elem = ref.current!.wrapElem as HTMLElement;
    expect(elem.scrollTop).toBe(605);
    fireEvent.scroll(elem);

    // every row turns out 50px: rows 28, 29 (overlap) are above row 30
    measure(() => 50);

    const anchor = ref.current!.getAnchor();
    expect(anchor).toMatchObject({ index: 30, key: 30, offset: 5 });
  });

  test('initialAnchor opens at a key, prepending keeps the view', () => {
    let keys = Array.from({ length: 50 }, (_, i) => `m${i + 50}`);
    const getItemKey = (i: number) => keys[i];
    const props = {
      itemsCount: 50,
      totalCount: 50,
      getItemKey,
      initialAnchor: { key: 'm70', offset: 3 },
    };
    const { ref, rerender } = renderList(props);
    const elem = ref.current!.wrapElem as HTMLElement;

    expect(ref.current!.getAnchor()).toMatchObject({ key: 'm70', offset: 3 });

    keys = Array.from({ length: 70 }, (_, i) => `m${i + 30}`);
    rerender(
      <List
        ref={ref}
        dynamicHeight
        itemHeight={20}
        overlapCount={2}
        renderItem={({ key }) => <p key={key}>row {key}</p>}
        {...props}
        getItemKey={i => keys[i]}
        itemsCount={70}
        totalCount={70}
      />
    );

    expect(elem.scrollTop).toBe(40 * 20 + 3);
    expect(ref.current!.getAnchor()).toMatchObject({ key: 'm70', offset: 3 });
  });

  test('stickToBottom keeps the bottom while the last row grows', () => {
    const { ref } = renderList({
      stickToBottom: true,
      itemsCount: 5,
      totalCount: 5,
    });
    const elem = ref.current!.wrapElem as HTMLElement;

    // 5 rows x 20px fill the 100px viewport: already at the bottom
    fireEvent.scroll(elem);
    measure(i => (i === 4 ? 300 : 20));
    expect(elem.scrollHeight).toBe(4 * 20 + 300);
    expect(elem.scrollTop).toBe(elem.scrollHeight);
  });
});
