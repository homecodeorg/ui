import React from 'react';
import { act, render } from '@testing-library/react';

const observers: MockObserver[] = [];

class MockObserver {
  cb: (...args: any[]) => void;
  targets = new Set<Element>();
  observeCalls = 0;
  constructor(cb) {
    this.cb = cb;
    observers.push(this);
  }
  observe(el: Element) {
    this.observeCalls += 1;
    this.targets.add(el);
  }
  unobserve(el: Element) {
    this.targets.delete(el);
  }
  disconnect() {
    this.targets.clear();
  }
}

(window as any).ResizeObserver = MockObserver;

// Required after the mock: the helper picks native observers on load.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Scroll } = require('./Scroll');

const observedElems = () =>
  observers.flatMap(o => Array.from(o.targets)) as Element[];

describe('Scroll observers', () => {
  beforeEach(() => {
    observers.length = 0;
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  test('unmount releases every observed element (no leaked chat DOM)', () => {
    const { container, unmount } = render(
      <Scroll y onInnerRef={() => {}}>
        <div className="content">a</div>
      </Scroll>
    );
    const inner = container.querySelector('.content')!.parentElement!;

    expect(observedElems()).toEqual(
      expect.arrayContaining([inner, inner.firstElementChild])
    );

    unmount();
    expect(observedElems()).toHaveLength(0);
  });

  test('re-renders with an inline onInnerRef do not re-subscribe', () => {
    const onInnerRef = jest.fn();
    const { rerender } = render(
      <Scroll y onInnerRef={el => onInnerRef(el)}>
        <div>a</div>
      </Scroll>
    );
    const created = observers.length;

    for (let i = 0; i < 5; i++) {
      rerender(
        <Scroll y onInnerRef={el => onInnerRef(el)}>
          <div>a</div>
        </Scroll>
      );
    }

    expect(observers).toHaveLength(created);
    expect(observers.every(o => o.observeCalls <= 1)).toBe(true);
  });

  test('no polling timer is left running', () => {
    render(
      <Scroll y>
        <div>a</div>
      </Scroll>
    );
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(jest.getTimerCount()).toBe(0);
  });

  test('watches children added later', async () => {
    const { rerender, container } = render(
      <Scroll y>
        <div className="a">a</div>
      </Scroll>
    );

    rerender(
      <Scroll y>
        <div className="a">a</div>
        <div className="b">b</div>
      </Scroll>
    );
    // MutationObserver callbacks are microtasks.
    await act(async () => {});

    expect(observedElems()).toContain(container.querySelector('.b'));
  });
});
