import { Component, createRef } from 'react';
import type { DragEvent, PointerEvent as ReactPointerEvent } from 'react';
import Time from 'timen';
import cn from 'classnames';

import * as T from './Draggable.types';
import * as H from './Draggable.helpers';
import S from './Draggable.styl';

const DURATION = 200;
// A press that moves less than this is a click
const THRESHOLD = 4;
// Close to the edge of the scroll the list scrolls by itself
const SCROLL_EDGE = 48;
const SCROLL_SPEED = 12;

type State = {
  // dragged, or on its way to its place after the release
  activeId: string | null;
  isDragging: boolean;
};

type Snapshot = Map<string, H.Point> | null;

type Drag = {
  id: string;
  start: H.Point;
  pointer: H.Point;
  // where the item was drawn when the drag started
  origin: H.Point;
  target: string;
  scrollElem: HTMLElement | null;
};

function getScrollParent(elem: HTMLElement): HTMLElement | null {
  for (let p = elem.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return null;
}

/**
 * Items are never moved by jumps: while dragging they are shifted with
 * transforms, and once the new order is rendered each item goes on from the
 * point where it was drawn to its new place (FLIP).
 */
export class Draggable extends Component<T.Props, State, Snapshot> {
  state: State = { activeId: null, isDragging: false };

  rootRef = createRef<HTMLDivElement>();

  elems = new Map<string, HTMLElement>();
  elemRefs = new Map<string, (elem: HTMLElement | null) => void>();

  press: { id: string; pointerId: number; start: H.Point } | null = null;
  drag: Drag | null = null;
  // released, waits for the new order to be rendered
  isReleased = false;

  timers = Time.create();
  frame = 0;

  getSnapshotBeforeUpdate(prevProps: T.Props): Snapshot {
    const prev = prevProps.items;
    const { items } = this.props;

    if (H.isSameOrder(prev, items)) return null;
    if (!this.state.activeId && !H.isReordered(prev, items)) return null;

    return this.getDrawnPositions();
  }

  componentDidUpdate(prevProps: T.Props, _prevState: State, drawn: Snapshot) {
    if (drawn) {
      // the list was changed by someone else while dragging
      if (this.drag) this.stopDrag();
      this.settle(drawn);
    }

    if (this.props.disabled && !prevProps.disabled) this.cancel();
  }

  componentWillUnmount() {
    this.unsubscribe();
    this.timers.clear();
    cancelAnimationFrame(this.frame);
  }

  subscribe() {
    document.addEventListener('pointermove', this.onPointerMove);
    document.addEventListener('pointerup', this.onPointerUp);
    document.addEventListener('pointercancel', this.cancel);
    document.addEventListener('keydown', this.onKeyDown, true);
  }

  unsubscribe() {
    document.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('pointerup', this.onPointerUp);
    document.removeEventListener('pointercancel', this.cancel);
    document.removeEventListener('keydown', this.onKeyDown, true);
  }

  getElemRef(id: string) {
    let ref = this.elemRefs.get(id);

    if (!ref) {
      ref = elem => {
        if (elem) this.elems.set(id, elem);
        else {
          this.elems.delete(id);
          this.elemRefs.delete(id);
        }
      };
      this.elemRefs.set(id, ref);
    }

    return ref;
  }

  getInner = (id: string) =>
    this.elems.get(id)?.firstElementChild as HTMLElement | undefined;

  // a virtualized list may have only some of the items in the DOM
  getMountedIds = () => this.props.items.filter(id => this.elems.has(id));

  getDrawnPositions() {
    const positions = new Map<string, H.Point>();

    this.elems.forEach((_, id) => {
      const { left, top } = this.getInner(id).getBoundingClientRect();
      positions.set(id, { x: left, y: top });
    });

    return positions;
  }

  setShift(id: string, { x, y }: H.Point, isAnimated: boolean) {
    const { style } = this.getInner(id);
    const isShifted = Math.abs(x) > 0.5 || Math.abs(y) > 0.5;

    style.transition = isAnimated ? `transform ${DURATION}ms ease-out` : 'none';
    style.transform = isShifted ? `translate(${x}px, ${y}px)` : '';
  }

  onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const { currentTarget, pointerId, clientX: x, clientY: y } = e;
    const target = e.target as HTMLElement;

    if (this.press || this.drag || e.button > 0) return;
    // from a popup rendered elsewhere
    if (!currentTarget.contains(target)) return;

    if (this.props.withHandle) {
      const handle = target.closest('[data-drag-handle]');
      if (!handle || !currentTarget.contains(handle)) return;
    }

    e.stopPropagation();

    this.press = { id: currentTarget.dataset.id, pointerId, start: { x, y } };
    this.subscribe();
  };

  // The browser's own drag of images and links would take the pointer away
  onNativeDragStart = (e: DragEvent) => {
    if (this.press) e.preventDefault();
  };

  onPointerMove = (e: PointerEvent) => {
    const { press } = this;

    if (!press || e.pointerId !== press.pointerId) return;

    const pointer = { x: e.clientX, y: e.clientY };

    if (!this.drag) {
      const { x, y } = press.start;
      if (Math.hypot(pointer.x - x, pointer.y - y) < THRESHOLD) return;
      if (!this.startDrag(pointer)) return;
    }

    this.drag.pointer = pointer;
    this.update();
  };

  onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== this.press?.pointerId) return;
    if (!this.drag) return this.stopDrag();

    e.stopPropagation();
    e.preventDefault();
    this.preventClick();

    const { items, onChange, mode = 'swap' } = this.props;
    const { id, target } = this.drag;

    this.stopDrag();

    if (id === target) return this.settle();

    this.isReleased = true;
    onChange?.(
      H.reorder(items, items.indexOf(id), items.indexOf(target), mode)
    );
    // The new order is not taken: everything goes back
    this.timers.after(50, () => this.isReleased && this.settle());
  };

  onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !this.drag) return;
    e.stopPropagation();
    this.cancel();
  };

  // The click that follows the release is not meant for the item
  preventClick() {
    const onClick = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };

    document.addEventListener('click', onClick, true);
    setTimeout(() => document.removeEventListener('click', onClick, true));
  }

  startDrag(pointer: H.Point) {
    const { id, start } = this.press;
    const elem = this.elems.get(id);

    if (!elem || this.props.disabled) return false;

    // The previous one is still on its way: it goes on, all of them do
    if (this.state.activeId) this.land();

    const inner = this.getInner(id);
    const drawn = inner.getBoundingClientRect();
    this.setShift(id, { x: 0, y: 0 }, false);
    const rest = inner.getBoundingClientRect();
    const slot = elem.getBoundingClientRect();

    this.drag = {
      id,
      start,
      pointer,
      origin: {
        x: slot.left + drawn.left - rest.left,
        y: slot.top + drawn.top - rest.top,
      },
      target: id,
      scrollElem: getScrollParent(elem),
    };

    window.getSelection()?.removeAllRanges();
    this.setState({ activeId: id, isDragging: true });
    this.props.onDragStart?.(id);
    this.frame = requestAnimationFrame(this.autoScroll);

    return true;
  }

  stopDrag() {
    this.press = null;
    this.drag = null;
    this.unsubscribe();
    cancelAnimationFrame(this.frame);
    if (this.state.isDragging) this.setState({ isDragging: false });
  }

  cancel = () => {
    const isDragging = !!this.drag;

    this.stopDrag();
    if (isDragging) this.settle();
  };

  /** The part of the scroll on the screen. */
  getView() {
    const rect = this.drag.scrollElem?.getBoundingClientRect();

    return {
      top: Math.max(0, rect?.top ?? 0),
      bottom: Math.min(window.innerHeight, rect?.bottom ?? Infinity),
    };
  }

  update() {
    const { mode = 'swap' } = this.props;
    const { id, start, pointer, origin, target } = this.drag;
    const ids = this.getMountedIds();
    const from = ids.indexOf(id);

    if (from < 0) return;

    const slots: H.Rect[] = ids.map(item =>
      this.elems.get(item).getBoundingClientRect()
    );
    const axis = H.getAxis(slots);
    const { width, height } = slots[from];
    const dragged = {
      left: origin.x + pointer.x - start.x,
      top: origin.y + pointer.y - start.y,
      width,
      height,
    };

    // In a list it goes only along the list
    if (mode === 'push' && axis !== 'grid') {
      const first = slots[0];
      const last = slots[slots.length - 1];
      const clamp = (value: number, min: number, max: number) =>
        Math.max(min, Math.min(max, value));

      if (axis === 'y') {
        const view = this.getView();

        dragged.left = slots[from].left;
        dragged.top = clamp(
          // not out of sight when the pointer leaves the scroll
          clamp(
            dragged.top,
            view.top + SCROLL_EDGE - height,
            view.bottom - SCROLL_EDGE
          ),
          first.top,
          last.top + last.height - height
        );
      } else {
        dragged.top = slots[from].top;
        dragged.left = clamp(
          dragged.left,
          first.left,
          last.left + last.width - width
        );
      }
    }

    const to = H.getTarget({
      slots,
      from,
      current: Math.max(0, ids.indexOf(target)),
      dragged,
      pointer,
      axis,
      mode,
    });
    const order = H.reorder(
      ids.map((_, i) => i),
      from,
      to,
      mode
    );
    const positions = H.getPositions(slots, order, axis);

    this.drag.target = ids[to];

    ids.forEach((item, i) => {
      const { x, y } =
        i === from ? { x: dragged.left, y: dragged.top } : positions[i];

      this.setShift(
        item,
        { x: x - slots[i].left, y: y - slots[i].top },
        i !== from
      );
    });
  }

  autoScroll = () => {
    if (!this.drag) return;

    const { scrollElem, pointer, start } = this.drag;

    if (scrollElem) {
      const view = this.getView();
      const above = view.top + SCROLL_EDGE - pointer.y;
      const below = pointer.y - (view.bottom - SCROLL_EDGE);
      const speed = (depth: number) =>
        Math.ceil(Math.min(1, depth / SCROLL_EDGE) * SCROLL_SPEED);
      let delta = 0;

      if (above > 0 && pointer.y < start.y) delta = -speed(above);
      else if (below > 0 && pointer.y > start.y) {
        // the dragged item itself makes the content longer: stop at the last one
        const lastId = this.getMountedIds().pop();
        const last = this.elems.get(lastId).getBoundingClientRect();
        delta = Math.max(0, Math.min(speed(below), last.bottom - view.bottom));
      }

      if (delta) {
        const before = scrollElem.scrollTop;
        scrollElem.scrollTop += delta;
        if (scrollElem.scrollTop !== before) this.update();
      }
    }

    this.frame = requestAnimationFrame(this.autoScroll);
  };

  /** Takes every item from where it was drawn to its place. */
  settle(drawn = this.getDrawnPositions()) {
    const ids = this.getMountedIds();

    this.isReleased = false;
    this.timers.clear();

    ids.forEach(id => this.setShift(id, { x: 0, y: 0 }, false));

    const places = ids.map(id => this.getInner(id).getBoundingClientRect());

    ids.forEach((id, i) => {
      const from = drawn.get(id);
      if (!from) return;
      const { left, top } = places[i];
      this.setShift(id, { x: from.x - left, y: from.y - top }, false);
    });

    // the browser has to see the start point before the transition
    this.rootRef.current?.getBoundingClientRect();

    ids.forEach(id => this.setShift(id, { x: 0, y: 0 }, true));
    this.timers.after(DURATION, this.finish);
  }

  finish = () => {
    this.elems.forEach((_, id) => {
      const { style } = this.getInner(id);
      style.transition = '';
      style.transform = '';
    });
    this.land();
  };

  land() {
    const { activeId } = this.state;

    this.isReleased = false;
    this.timers.clear();

    if (activeId === null) return;
    this.setState({ activeId: null });
    this.props.onDragEnd?.(activeId);
  }

  renderRow = (index: number) => {
    const { items, itemClassName, renderItem, disabled } = this.props;
    const id = items[index];
    const isActive = id === this.state.activeId;

    return (
      <div
        key={id}
        ref={this.getElemRef(id)}
        data-id={id}
        data-dragging={isActive || undefined}
        className={cn(S.item, itemClassName, isActive && S.active)}
        onPointerDown={disabled ? undefined : this.onPointerDown}
        onDragStart={this.onNativeDragStart}
      >
        <div className={S.inner}>{renderItem(id, index, isActive)}</div>
      </div>
    );
  };

  render() {
    const { items, className, withHandle, renderList, children } = this.props;

    return (
      <div
        ref={this.rootRef}
        className={cn(
          S.root,
          !renderList && S.list,
          withHandle ? S.withHandle : S.wholeItem,
          this.state.isDragging && S.isDragging,
          className
        )}
      >
        {renderList
          ? renderList(this.renderRow)
          : items.map((_, index) => this.renderRow(index))}
        {children}
      </div>
    );
  }
}
