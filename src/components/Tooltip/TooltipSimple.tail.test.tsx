import { act, fireEvent, render } from '@testing-library/react';
import '@testing-library/jest-dom';

import { TooltipSimple } from './TooltipSimple';

const rect = (r: Partial<DOMRect>) => () =>
  ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {}, ...r }) as DOMRect;

beforeAll(() => {
  (HTMLElement.prototype as any).showPopover = function () {};
  (HTMLElement.prototype as any).hidePopover = function () {};
});

function open(props: any, triggerRect: Partial<DOMRect>) {
  const { container } = render(
    <TooltipSimple content="tip" {...props}>
      <span>i</span>
    </TooltipSimple>
  );
  const [trigger, tooltip] = Array.from(container.children) as HTMLElement[];
  trigger.getBoundingClientRect = rect(triggerRect);
  tooltip.getBoundingClientRect = rect({ width: 200, height: 40 });
  jest.useFakeTimers();
  fireEvent.mouseEnter(trigger);
  act(() => jest.runAllTimers());
  jest.useRealTimers();
  return tooltip;
}

const trigger = { left: 300, right: 320, top: 300, bottom: 320, width: 20, height: 20 };

describe('TooltipSimple tail', () => {
  it('is off by default', () => {
    expect(open({}, trigger).className).not.toMatch(/withTail/);
  });

  it('adds the tail class when tail is set', () => {
    expect(open({ tail: true }, trigger).className).toMatch(/withTail/);
  });

  it('aims at the trigger center on corner directions', () => {
    // bottom-right: tooltip left = trigger left (300), center at 310 -> 10px in
    const t = open({ tail: true, direction: 'bottom-right' }, trigger);
    expect(t.style.getPropertyValue('--tooltip-tail-x')).toBe('10px');
  });

  it('follows the trigger when the viewport clamp shifts the tooltip', () => {
    // top near the left edge: tooltip clamped to left 10, trigger center at 15
    const t = open(
      { tail: true, direction: 'top' },
      { left: 5, right: 25, top: 300, bottom: 320, width: 20, height: 20 }
    );
    expect(t.style.left).toBe('10px');
    expect(t.style.getPropertyValue('--tooltip-tail-x')).toBe('10px'); // 5px, kept off the corner
  });

  it('centers vertically for side directions', () => {
    const t = open({ tail: true, direction: 'right' }, trigger);
    expect(t.style.getPropertyValue('--tooltip-tail-y')).toBe('20px');
  });
});
