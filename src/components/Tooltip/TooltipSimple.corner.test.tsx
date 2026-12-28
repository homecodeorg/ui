import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import '@testing-library/jest-dom';

import { TooltipSimple } from './TooltipSimple';

const rect = (r: Partial<DOMRect>) => () =>
  ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {}, ...r }) as DOMRect;

beforeAll(() => {
  // jsdom has no popover API.
  (HTMLElement.prototype as any).showPopover = function () {};
  (HTMLElement.prototype as any).hidePopover = function () {};
});

function open(direction: any) {
  const { container } = render(
    <TooltipSimple content="tip" direction={direction}>
      <span>i</span>
    </TooltipSimple>
  );
  const [trigger, tooltip] = Array.from(container.children) as HTMLElement[];
  trigger.getBoundingClientRect = rect({ left: 100, right: 120, top: 50, bottom: 70, width: 20, height: 20 });
  tooltip.getBoundingClientRect = rect({ width: 200, height: 40 });
  jest.useFakeTimers();
  fireEvent.mouseEnter(trigger);
  act(() => jest.runAllTimers());
  jest.useRealTimers();
  return tooltip;
}

describe('TooltipSimple corner directions', () => {
  it('bottom-right opens below, from the trigger left edge', () => {
    const t = open('bottom-right');
    expect(t.style.left).toBe('100px');
    expect(t.style.top).toBe('78px');
    expect(t).toHaveAttribute('data-direction', 'bottom-right');
  });

  it('top-left opens above, ending at the trigger right edge', () => {
    const t = open('top-left');
    expect(t.style.left).toBe('10px'); // 120 - 200 clamped to the 10px padding
    expect(t.style.top).toBe('10px'); // 50 - 40 - 8 = 2, clamped
  });
});
