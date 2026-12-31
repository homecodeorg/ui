import { act, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';

import { Draggable } from './Draggable';
import * as H from './Draggable.helpers';
import type { Props } from './Draggable.types';

const column = (heights: number[], gap = 0) => {
  let top = 0;
  return heights.map(height => {
    const rect = { left: 0, top, width: 100, height };
    top += height + gap;
    return rect;
  });
};

const grid = [
  { left: 0, top: 0, width: 50, height: 50 },
  { left: 54, top: 0, width: 50, height: 50 },
  { left: 0, top: 54, width: 50, height: 50 },
];

describe('Draggable helpers', () => {
  it('tells a column, a row and a grid', () => {
    expect(H.getAxis(column([10, 20]))).toBe('y');
    expect(H.getAxis(grid.slice(0, 2))).toBe('x');
    expect(H.getAxis(grid)).toBe('grid');
  });

  it('reorders by swap and by push', () => {
    const items = ['a', 'b', 'c', 'd'];
    expect(H.reorder(items, 0, 2, 'swap')).toEqual(['c', 'b', 'a', 'd']);
    expect(H.reorder(items, 0, 2, 'push')).toEqual(['b', 'c', 'a', 'd']);
    expect(H.reorder(items, 3, 1, 'push')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('keeps the heights and gaps of a column', () => {
    const slots = column([40, 100, 60], 10);
    const tops = H.getPositions(slots, [1, 2, 0], 'y').map(({ y }) => y);
    expect(tops).toEqual([180, 0, 110]);
  });

  const target = (params: Partial<Parameters<typeof H.getTarget>[0]>) =>
    H.getTarget({
      slots: column([40, 100, 60]),
      from: 0,
      current: 0,
      dragged: { left: 0, top: 0, width: 100, height: 40 },
      pointer: { x: 0, y: 0 },
      axis: 'y',
      mode: 'push',
      ...params,
    });

  it('pushes an item once its half is passed', () => {
    const at = (top: number) =>
      target({ dragged: { left: 0, top, width: 100, height: 40 } });
    expect(at(45)).toBe(0);
    expect(at(55)).toBe(1);
    expect(at(135)).toBe(2);
  });

  it('swaps with the item under the pointer, keeps it in a gap, goes home outside', () => {
    const at = (x: number, y: number) =>
      target({ slots: grid, axis: 'grid', mode: 'swap', current: 2, pointer: { x, y } });
    expect(at(60, 10)).toBe(1);
    expect(at(52, 10)).toBe(2);
    expect(at(500, 10)).toBe(0);
  });
});

describe('Draggable', () => {
  const HEIGHT = 50;
  const translateY = (elem: Element) =>
    Number(
      /translate\([^,]+, ([-\d.]+)px/.exec(
        (elem as HTMLElement).style.transform
      )?.[1] || 0
    );

  // jsdom has no layout: items stand one under another, moved by transforms
  beforeEach(() => {
    jest.useFakeTimers();
    jest
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        const item = this.closest('[data-id]');
        if (!item) return new DOMRectMock(0, 0, 100, 0);
        const index = [...item.parentElement.children].indexOf(item);
        const shift = this === item ? 0 : translateY(item.firstElementChild);
        return new DOMRectMock(0, index * HEIGHT + shift, 100, HEIGHT);
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  class DOMRectMock {
    right: number;
    bottom: number;
    x: number;
    y: number;
    constructor(
      public left: number,
      public top: number,
      public width: number,
      public height: number
    ) {
      this.right = left + width;
      this.bottom = top + height;
      this.x = left;
      this.y = top;
    }
    toJSON() {}
  }

  const pointer = (type: string, target: Element | Document, y: number) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: 10,
      clientY: y,
    });
    act(() => void target.dispatchEvent(event));
  };

  const setup = (props: Partial<Props> = {}) => {
    const onChange = jest.fn();
    const onDragEnd = jest.fn();
    const onClick = jest.fn();

    function List() {
      const [items, setItems] = useState(['a', 'b', 'c']);
      return (
        <Draggable
          items={items}
          mode="push"
          onChange={next => {
            onChange(next);
            setItems(next);
          }}
          onDragEnd={onDragEnd}
          renderItem={id => (
            <button onClick={onClick}>
              <i data-drag-handle>{id}</i>
            </button>
          )}
          {...props}
        />
      );
    }

    const { container } = render(<List />);
    const item = (id: string) => container.querySelector(`[data-id="${id}"]`);
    const inner = (id: string) => item(id).firstElementChild as HTMLElement;
    const order = () =>
      [...container.querySelectorAll('[data-id]')]
        .map(elem => (elem as HTMLElement).dataset.id)
        .join('');

    const isActive = (id: string) => item(id).hasAttribute('data-dragging');

    return { item, inner, order, isActive, onChange, onDragEnd, onClick };
  };

  it('moves the others while dragging, then changes the order and lands', () => {
    const { item, inner, order, isActive, onChange, onDragEnd } = setup();

    pointer('pointerdown', item('a').querySelector('i'), 10);
    pointer('pointermove', document, 80);

    expect(translateY(inner('a'))).toBe(70);
    expect(translateY(inner('b'))).toBe(-HEIGHT);
    expect(inner('b').style.transition).toContain('transform');
    expect(isActive('a')).toBe(true);
    expect(order()).toBe('abc');

    const shifts: Record<string, number> = {};
    const setTransform = jest.spyOn(Draggable.prototype, 'setShift');

    pointer('pointerup', document, 80);

    // each goes on from the point where it was drawn: a at 70 (its new place
    // is 50), b already stands at its new place
    setTransform.mock.calls.forEach(([id, { y }, isAnimated]) => {
      if (!isAnimated && y) shifts[id] = y;
    });
    expect(shifts).toEqual({ a: 20 });
    expect(order()).toBe('bac');
    expect(onChange).toHaveBeenCalledWith(['b', 'a', 'c']);
    expect(onDragEnd).not.toHaveBeenCalled();

    act(() => void jest.advanceTimersByTime(400));
    expect(onDragEnd).toHaveBeenCalledWith('a');
    expect(isActive('a')).toBe(false);
    expect(inner('a').style.transform).toBe('');
  });

  it('goes back on Escape', () => {
    const { item, inner, order, onChange } = setup();

    pointer('pointerdown', item('a'), 10);
    pointer('pointermove', document, 80);
    fireEvent.keyDown(document, { key: 'Escape' });
    act(() => void jest.advanceTimersByTime(400));

    expect(order()).toBe('abc');
    expect(onChange).not.toHaveBeenCalled();
    expect(inner('b').style.transform).toBe('');
  });

  it('goes back when the new order is not taken', () => {
    const onChange = jest.fn();
    const { item, inner, isActive } = setup({ onChange });

    pointer('pointerdown', item('a'), 10);
    pointer('pointermove', document, 80);
    pointer('pointerup', document, 80);
    act(() => void jest.advanceTimersByTime(600));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(inner('a').style.transform).toBe('');
    expect(isActive('a')).toBe(false);
  });

  it('leaves clicks alone and drags only by the handle when asked', () => {
    const { item, isActive, onClick } = setup({ withHandle: true });
    const button = item('a').querySelector('button');

    pointer('pointerdown', button, 10);
    pointer('pointermove', document, 80);
    expect(isActive('a')).toBe(false);
    pointer('pointerup', document, 80);

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    pointer('pointerdown', item('a').querySelector('i'), 10);
    pointer('pointermove', document, 80);
    expect(isActive('a')).toBe(true);
  });
});
