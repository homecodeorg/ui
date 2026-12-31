import React, { useRef } from 'react';
import { act, render } from '@testing-library/react';

import { useAutoScroll } from './useAutoScroll';

const observers: MockResizeObserver[] = [];

class MockResizeObserver {
  cb: () => void;
  constructor(cb: () => void) {
    this.cb = cb;
    observers.push(this);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

const fireResize = () => observers.forEach(o => o.cb());

function setup() {
  const el = document.createElement('div');
  let scrollTop = 0;
  const size = { scrollHeight: 2000, clientHeight: 800 };
  Object.defineProperty(el, 'scrollHeight', { get: () => size.scrollHeight });
  Object.defineProperty(el, 'clientHeight', { get: () => size.clientHeight });
  Object.defineProperty(el, 'scrollTop', {
    get: () => scrollTop,
    set: v => {
      scrollTop = Math.max(0, Math.min(v, size.scrollHeight - size.clientHeight));
    },
  });

  function Host({ enabled = true }: { enabled?: boolean }) {
    const innerRef = useRef<HTMLDivElement>(el);
    const isDraggingRef = useRef(false);
    useAutoScroll({ enabled, innerRef, isDraggingRef });
    return null;
  }

  const { rerender } = render(<Host />);
  const setEnabled = (enabled: boolean) => rerender(<Host enabled={enabled} />);
  return { el, size, setEnabled };
}

describe('useAutoScroll', () => {
  const realRO = (window as any).ResizeObserver;
  const realRaf = window.requestAnimationFrame;
  let rafs: FrameRequestCallback[];

  beforeEach(() => {
    observers.length = 0;
    rafs = [];
    (window as any).ResizeObserver = MockResizeObserver;
    window.requestAnimationFrame = cb => {
      rafs.push(cb);
      return rafs.length;
    };
  });
  afterEach(() => {
    (window as any).ResizeObserver = realRO;
    window.requestAnimationFrame = realRaf;
  });

  it('jumps to the new bottom at once when the viewport shrinks', () => {
    const { el, size } = setup();
    expect(el.scrollTop).toBe(1200);

    // Mobile keyboard opens: the scroller gets shorter.
    size.clientHeight = 500;
    act(() => fireResize());

    // Same frame, no glide over the next animation frames.
    expect(el.scrollTop).toBe(1500);
  });

  it('glides (not jumps) when only the content grows', () => {
    const { el, size } = setup();

    size.scrollHeight = 2300;
    act(() => fireResize());

    expect(el.scrollTop).toBe(1200);
    expect(rafs.length).toBeGreaterThan(0);
  });

  it('glides down, not jumps, when turned on again later', () => {
    const { el, setEnabled } = setup();
    setEnabled(false);
    el.scrollTop = 200;

    setEnabled(true);
    expect(el.scrollTop).toBe(200);

    // A few frames later it is on its way, not there yet.
    for (let i = 1; i <= 6; i++) act(() => rafs.shift()?.(i * 16));
    expect(el.scrollTop).toBeGreaterThan(200);
    expect(el.scrollTop).toBeLessThan(1200);
  });
});
