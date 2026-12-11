import { Component, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import cn from 'classnames';
import compare from 'compareq';
import Time from 'timen';

import debounce from 'uilib/tools/debounce';
import { pick } from 'uilib/tools/object';
import throttle from 'uilib/tools/throttle';

import * as T from './Virtualized.types';
import * as H from './Virtualized.helpers';
import S from './Virtualized.styl';

class Virtualized extends Component<T.Props, T.State> {
  clearUnfreezeTimer;
  scrollTopInited = false;
  scrollElem: Element;
  lastScrollEndIndex = 0;

  // dynamicHeight
  heights: H.HeightsCache;
  heightsSignature = '';
  resizeObserver: ResizeObserver | null = null;
  // by row key: a row's element and ref stay with it when it changes index
  measureRefs = new Map<T.ItemKey, (elem: Element | null) => void>();
  measuredElems = new Map<T.ItemKey, Element>();
  lastAnchor: T.Anchor | null = null;
  wasAtBottom = false;
  initialAnchorApplied = false;
  // scrollTop we set ourselves: its scroll event is not the user leaving the
  // bottom
  ownScrollTop: number | null = null;

  onScrollThrottled: (e: MouseEvent) => void;
  onScrollDebounced: (e: MouseEvent) => void;

  static defaultProps = {
    overlapCount: 10,
    pageSize: 20,
  };

  constructor(props) {
    super(props);
    this.state = {
      id: null,
      height: H.getHeight(props),
      first: 0,
      last: 0,
      isFreezed: false,
      heightsVersion: 0,
    };

    this.heights = new H.HeightsCache(props.itemHeight, props.getItemKey);

    this.onScrollThrottled = throttle(this._onScroll, 150);
    this.onScrollDebounced = debounce(this._onScroll, 150);
    this.checkIfEnd = debounce(this.checkIfEnd, 200);
  }

  static getDerivedStateFromProps(props, { height }) {
    if (props.dynamicHeight) return null;

    const newHeight = H.getHeight(props);

    if (newHeight !== height) return { height: newHeight };
    return null;
  }

  componentDidMount() {
    const indexes = this.getIndexes();
    this.setState(indexes); // eslint-disable-line
    // });
    // document.addEventListener('scroll', this.onScroll, true);
  }

  getSnapshotBeforeUpdate(prevProps) {
    const { itemHeight, itemsCount, dynamicHeight } = this.props;

    if (itemsCount === 0 && itemsCount !== prevProps.itemsCount) return 0;
    if (this.scrollElem) {
      if (!dynamicHeight && itemHeight !== prevProps.itemHeight)
        return (itemHeight / prevProps.itemHeight) * this.scrollElem.scrollTop;
    }

    return null;
  }

  shouldComponentUpdate(
    nextProps: Readonly<T.Props>,
    nextState: Readonly<T.State>
  ): boolean {
    if (nextProps.id !== this.props.id) return true;
    if (nextProps.itemsCount !== this.props.itemsCount) return true;
    if (nextProps.wrapElem !== this.props.wrapElem) return true;
    if (nextProps.renderItem !== this.props.renderItem) return true;
    if (nextProps.totalCount !== this.props.totalCount) return true;
    if (nextProps.itemHeight !== this.props.itemHeight) return true;
    if (nextProps.dynamicHeight !== this.props.dynamicHeight) return true;
    if (nextProps.getItemKey !== this.props.getItemKey) return true;
    if (nextProps.overlapCount !== this.props.overlapCount) return true;
    if (nextProps.getItemProps !== this.props.getItemProps) return true;
    if (!compare(nextState, this.state)) return true;

    return false;
  }

  componentDidUpdate(prevProps, prevState, snapshot) {
    const state = {} as T.State;
    const scrollElemUpdated = this.scrollElem !== this.props.wrapElem;

    if (scrollElemUpdated) this.scrollElem = this.props.wrapElem;

    if (this.scrollElem) {
      const newScrollTop = this.getNewScrollTop(prevProps, snapshot);
      if (typeof newScrollTop === 'number')
        this.scrollElem.scrollTop = newScrollTop;
      else if (this.props.dynamicHeight) this.keepPosition(prevProps);
    }

    if (prevProps.id !== this.props.id) state.id = this.props.id;

    if (scrollElemUpdated || this.needUpdateIndexes(prevProps))
      Object.assign(state, this.getIndexes());

    if (this.needUpdateHeight(prevProps))
      state.height = H.getHeight(this.props);

    if (Object.keys(state).length) this.setState(state);
    if (this.props.dynamicHeight) this.recordPosition();
  }

  componentWillUnmount() {
    this.clearUnfreezeTimer?.();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.measuredElems.clear();
  }

  // ---- dynamicHeight ----

  syncHeights() {
    const { id, itemsCount, totalCount, itemHeight, getItemKey } = this.props;
    const signature = `${id}|${itemsCount}|${totalCount}`;

    this.heights.sync(
      Math.max(itemsCount || 0, totalCount || 0),
      itemHeight,
      getItemKey
    );

    // rows may have moved to other indexes
    if (signature !== this.heightsSignature) {
      this.heightsSignature = signature;
      if (getItemKey) this.heights.invalidate();
    }
  }

  setOwnScrollTop(value: number) {
    const elem = this.scrollElem;

    elem.scrollTop = value;
    this.ownScrollTop = elem.scrollTop;
  }

  getOffsetBefore() {
    return this.props.offsetBefore || 0;
  }

  isAtBottom() {
    const elem = this.scrollElem;

    if (!elem) return false;
    return elem.scrollTop + elem.clientHeight >= elem.scrollHeight - 2;
  }

  // Only a scroll event can leave the bottom: after a commit a new row may
  // already overflow before it is measured, which would read as "not at the
  // bottom" and break stickToBottom.
  recordPosition(fromScroll = false) {
    if (!this.scrollElem) return;
    this.lastAnchor = this.getAnchor();
    this.wasAtBottom = fromScroll
      ? this.isAtBottom()
      : this.wasAtBottom || this.isAtBottom();
  }

  // After the rows changed: stay at the bottom, open at initialAnchor, or keep
  // the row that was at the top of the viewport where it was.
  keepPosition(prevProps) {
    const { stickToBottom, initialAnchor, getItemKey, itemsCount } = this.props;
    const elem = this.scrollElem;
    const rowsChanged = ['id', 'itemsCount', 'totalCount'].some(
      key => prevProps[key] !== this.props[key]
    );

    if (!this.initialAnchorApplied && initialAnchor && itemsCount > 0) {
      if (this.scrollToKey(initialAnchor.key, initialAnchor.offset)) {
        this.initialAnchorApplied = true;
        return;
      }
    }

    if (!rowsChanged) return;

    if (stickToBottom && this.wasAtBottom) {
      this.setOwnScrollTop(elem.scrollHeight);
      return;
    }

    const anchor = this.lastAnchor;

    if (getItemKey && anchor && prevProps.id === this.props.id) {
      this.syncHeights();
      const index = this.heights.indexOfKey(anchor.key);

      if (index >= 0 && index !== anchor.index)
        this.setOwnScrollTop(
          this.getOffsetBefore() + this.heights.offset(index) + anchor.offset
        );
    }
  }

  getMeasureRef(key: T.ItemKey) {
    let ref = this.measureRefs.get(key);

    if (ref) return ref;

    ref = (elem: Element | null) => {
      const ro = this.getResizeObserver();
      const prev = this.measuredElems.get(key);

      if (prev && prev !== elem) {
        ro?.unobserve(prev);
        this.measuredElems.delete(key);
      }

      if (elem) {
        this.measuredElems.set(key, elem);
        ro?.observe(elem);
      } else {
        this.measureRefs.delete(key);
      }
    };

    this.measureRefs.set(key, ref);
    return ref;
  }

  getResizeObserver() {
    if (!this.resizeObserver && typeof ResizeObserver !== 'undefined')
      this.resizeObserver = new ResizeObserver(this.onResize);
    return this.resizeObserver;
  }

  onResize = (entries: ResizeObserverEntry[]) => {
    if (!this.resizeObserver) return; // unmounted

    const elem = this.scrollElem;
    const scrollTop = elem?.scrollTop ?? 0;
    const y = scrollTop - this.getOffsetBefore();

    this.syncHeights();

    const anchorIndex = this.heights.indexAt(Math.max(0, y));
    const anchorTop = this.heights.offset(anchorIndex);
    let changed = false;

    entries.forEach(({ target, borderBoxSize }) => {
      if (!target.isConnected) return;

      const index = Number((target as HTMLElement).dataset.index);
      const size = Array.isArray(borderBoxSize)
        ? borderBoxSize[0]?.blockSize
        : (borderBoxSize as any)?.blockSize;
      const height = size ?? (target as HTMLElement).offsetHeight;

      if (Number.isNaN(index)) return;
      if (this.heights.set(index, height)) changed = true;
    });

    if (!changed) return;

    const delta = y > 0 ? this.heights.offset(anchorIndex) - anchorTop : 0;
    // read before the commit below records the new position
    const stick = this.props.stickToBottom && this.wasAtBottom;

    // commit the new tops and list height in this frame, then move the scroll
    flushSync(() =>
      this.setState(({ heightsVersion }) => ({
        heightsVersion: heightsVersion + 1,
      }))
    );

    if (elem) {
      if (stick) this.setOwnScrollTop(elem.scrollHeight);
      else if (delta) this.setOwnScrollTop(scrollTop + delta);
    }

    const indexes = this.getIndexes();

    if (indexes && !compare(indexes, pick(this.state, ['first', 'last'])))
      this.setState(indexes);

    this.recordPosition();
  };

  /** Row at the top of the viewport (dynamicHeight). */
  getAnchor(): T.Anchor | null {
    if (!this.scrollElem || !this.props.dynamicHeight) return null;

    this.syncHeights();
    if (!this.heights.count) return null;

    const y = Math.max(0, this.scrollElem.scrollTop - this.getOffsetBefore());
    const index = this.heights.indexAt(y);

    return {
      index,
      key: this.heights.getKey(index),
      offset: y - this.heights.offset(index),
    };
  }

  getItemOffset(index: number) {
    if (!this.props.dynamicHeight) return index * this.props.itemHeight;

    this.syncHeights();
    return this.heights.offset(index);
  }

  scrollToIndex(index: number, offset = 0) {
    if (!this.scrollElem) return;
    this.scrollElem.scrollTop =
      this.getOffsetBefore() + this.getItemOffset(index) + offset;
  }

  /** Returns false when no row has this key (or there is no scroll element). */
  scrollToKey(key: T.ItemKey, offset = 0) {
    if (!this.scrollElem) return false;

    this.syncHeights();
    const index = this.heights.indexOfKey(key);

    if (index < 0) return false;
    this.scrollToIndex(index, offset);
    return true;
  }

  // ---- /dynamicHeight ----

  needUpdateIndexes(prevProps) {
    // const { wrapElem } = this.props;

    // if (!prevProps.wrapElem && wrapElem) return true;

    return ['id', 'itemsCount', 'totalCount', 'overlapCount'].some(
      key => prevProps[key] !== this.props[key]
    );
  }

  needUpdateHeight(prevProps) {
    return ['totalCount', 'offsetAfter'].some(
      key => prevProps[key] !== this.props[key]
    );
  }

  getNewScrollTop(prevProps, snapshot) {
    const { initialScrollTop, scrollTop, itemsCount } = this.props;

    if (!this.scrollTopInited) {
      const scrollValue = initialScrollTop ?? scrollTop;

      if (scrollValue && prevProps.itemsCount && itemsCount) {
        this.scrollTopInited = true;
        return scrollValue;
      }
    }

    if (prevProps.initialScrollTop > 0 && initialScrollTop === 0) return 0;

    if (typeof scrollTop === 'number' && scrollTop !== prevProps.scrollTop)
      return scrollTop;

    if (typeof snapshot === 'number') return snapshot;

    return null;
  }

  getIndexes(): T.IndexesType | null {
    if (!this.scrollElem) return null;

    const { scrollTop, clientHeight } = this.scrollElem;

    if (this.props.dynamicHeight) {
      const { itemsCount, totalCount, overlapCount } = this.props;

      this.syncHeights();
      return H.getDynamicIndexes({
        heights: this.heights,
        scrollTop: scrollTop - this.getOffsetBefore(),
        clientHeight,
        itemsCount,
        totalCount,
        overlapCount,
      });
    }

    return H.getIndexes({
      scrollTop,
      clientHeight,
      ...pick(this.props, [
        'itemsCount',
        'totalCount',
        'itemHeight',
        'overlapCount',
      ]),
    });
  }

  _onScroll = e => {
    this.scrollElem = e.target;

    const { onScroll } = this.props;
    const indexes = this.getIndexes() as T.State;
    const { scrollTop } = this.scrollElem;

    if (onScroll) {
      const params = { scrollTop, ...indexes } as Parameters<
        typeof onScroll
      >[0];

      if (this.props.dynamicHeight) params.anchor = this.getAnchor();
      onScroll(params);
    }

    this.checkIfEnd();

    if (!compare(indexes, pick(this.state, ['first', 'last'])))
      this.setState({ ...indexes });

    this.unfreeze();
  };

  onScroll = (e: MouseEvent) => {
    if (this.props.dynamicHeight) {
      this.scrollElem = e.target as Element;
      const own = this.scrollElem.scrollTop === this.ownScrollTop;

      this.ownScrollTop = null;
      this.recordPosition(!own);
    }
    this.onScrollThrottled(e);
    this.onScrollDebounced(e);
  };

  checkIfEnd = () => {
    const { itemsCount, totalCount, pageSize, onScrollEnd } = this.props;

    if (itemsCount === totalCount) return;
    if (itemsCount < this.lastScrollEndIndex) {
      this.lastScrollEndIndex = 0; // Reset when list shrinks (e.g. filter cleared)
    }

    this.lastScrollEndIndex = Math.min(itemsCount + pageSize, totalCount);
    onScrollEnd?.();
  };

  unfreeze = () => {
    this.clearUnfreezeTimer?.();
    this.clearUnfreezeTimer = Time.after(200, () => {
      this.setState({ isFreezed: false });
    });
  };

  getItemProps = (index: number) => {
    const { getItemProps, offsetBefore, offsetAfter } = this.props;
    const props = {
      className: S.item,
      key: index,
    } as T.ItemProps;

    if (getItemProps) {
      const { className, ...rest } = getItemProps({
        index,
        offset: this.getItemOffset(index),
        offsetBefore,
        offsetAfter,
      });

      props.className = cn(props.className, className);
      Object.assign(props, rest);
    }

    return props;
  };

  renderItems() {
    const { itemsCount, renderItem } = this.props;
    const { first, last } = this.state;
    const items = [] as ReactNode[];

    if (itemsCount > 0) {
      for (let i = first; i <= last; i++) {
        const props = this.getItemProps(i);

        if (this.props.dynamicHeight) {
          // the wrapper is positioned and measured; the row inside is free to
          // size itself. Keyed by row key so a row keeps its element (and
          // gets measured anew) when rows are inserted before it.
          const { key, className, style, ...rest } = props;
          const rowKey = this.heights.getKey(i);

          items.push(
            <div
              key={rowKey}
              className={cn(className, S.measured)}
              style={style}
              data-index={i}
              ref={this.getMeasureRef(rowKey)}
            >
              {renderItem({ key, ...rest } as T.ItemProps)}
            </div>
          );
        } else {
          items.push(renderItem(props));
        }
      }
    }

    return items;
  }

  render() {
    const {
      children,
      className,
      pageSize,
      dynamicHeight,
      getItemKey,
      initialAnchor,
      stickToBottom,
      ...rest
    } = this.props;
    const { isFreezed } = this.state;
    const state = {
      ...pick(this.state, ['first', 'last', 'height']),
      ...pick(this.props, ['offsetBefore', 'offsetAfter']),
    };

    if (dynamicHeight) {
      const { itemsCount, offsetBefore = 0, offsetAfter = 0 } = this.props;

      this.syncHeights();
      state.height =
        this.heights.total(itemsCount) + offsetBefore + offsetAfter;
    }

    return children({
      ...rest,
      state,
      className: cn(S.root, isFreezed && S.freezeClicks, className),
      onScroll: this.onScroll,
      items: this.renderItems(),
    });
  }
}

export default Virtualized;
