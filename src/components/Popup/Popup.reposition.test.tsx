import React, { useState } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { config } from 'uilib/tools/config';

// Resize observers are captured so a test can fire one the way the browser
// does: after layout, outside React, before paint.
const resizeCallbacks = new Map<Element, () => void>();

class ResizeObserverMock {
  cb: () => void;
  constructor(cb: () => void) {
    this.cb = cb;
  }
  observe(elem: Element) {
    resizeCallbacks.set(elem, this.cb);
  }
  unobserve(elem: Element) {
    resizeCallbacks.delete(elem);
  }
  disconnect() {}
}

(window as unknown as { ResizeObserver: unknown }).ResizeObserver =
  ResizeObserverMock;

// Required after the mock: the resize helper picks native observers on load.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Popup } = require('./Popup');

let triggerLeft: (trigger: HTMLElement) => number;

beforeAll(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;

  const native = HTMLElement.prototype.getBoundingClientRect;
  jest
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') !== 'button') return native.call(this);
      const left = triggerLeft(this);
      return {
        x: left,
        y: 500,
        left,
        top: 500,
        right: left + 100,
        bottom: 540,
        width: 100,
        height: 40,
        toJSON: () => ({}),
      } as DOMRect;
    });
});

beforeEach(() => {
  resizeCallbacks.clear();
  triggerLeft = () => 100;
  const overlay = document.createElement('div');
  overlay.id = config.appOverlayId;
  document.body.appendChild(overlay);
});

afterEach(() => {
  document.getElementById(config.appOverlayId)?.remove();
});

const getTrigger = () =>
  document.querySelector('[role="button"]') as HTMLElement;
const getWrapper = () =>
  document.querySelector('[data-popup-id]:not([role="button"])')
    ?.parentElement as HTMLElement;

describe('Popup position', () => {
  it('anchors to the trigger as it is after the commit that opens it', () => {
    // A select whose trigger shows a longer label (so it starts further left)
    // once open, changed in the same commit as the open.
    triggerLeft = trigger =>
      (trigger.querySelector('input') as HTMLInputElement).value ===
      'long label'
        ? 40
        : 100;

    function Select() {
      const [open, setOpen] = useState(false);
      return (
        <Popup
          direction="bottom"
          animated={false}
          focusControl
          isOpen={open}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          trigger={<input readOnly value={open ? 'long label' : 'short'} />}
          content={<div>menu</div>}
        />
      );
    }

    render(<Select />);
    act(() => {
      fireEvent.focus(getTrigger());
    });

    expect(getWrapper().style.left).toBe('40px');
  });

  it('follows a trigger resize in the same frame, before paint', () => {
    render(
      <Popup
        direction="bottom"
        animated={false}
        isOpen
        trigger={<span>trigger</span>}
        content={<div>menu</div>}
      />
    );
    act(() => {
      resizeCallbacks.get(getTrigger())?.();
    });
    expect(getWrapper().style.left).toBe('100px');

    triggerLeft = () => 30;
    // No act(): the browser paints right after resize observers run, so the
    // new position must already be in the DOM when the callback returns.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    resizeCallbacks.get(getTrigger())?.();
    env.IS_REACT_ACT_ENVIRONMENT = true;

    expect(getWrapper().style.left).toBe('30px');
  });
});
