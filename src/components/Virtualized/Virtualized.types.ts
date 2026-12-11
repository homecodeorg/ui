import { ReactElement, ReactNode } from 'react';
import { ComponentType } from 'uilib/types';

export type IndexesType = {
  first: number;
  last: number;
};

export type ItemProps = ComponentType & {
  // inline style to be applied to the item container.
  style?: any;
  key: number;
};

export type DefaultProps = {
  overlapCount: number;
};

export type State = IndexesType & {
  id: string;
  height: number;
  isFreezed: boolean;
  // bumped when measured row heights change (dynamicHeight)
  heightsVersion: number;
};

export type ItemKey = string | number;

// Row at the top of the viewport: `offset` is how many px the viewport top is
// below that row's top.
export type Anchor = {
  index: number;
  key: ItemKey;
  offset: number;
};

type RenderProps = ComponentType & {
  state: IndexesType & { height: number };
  items: ReactNode[];
  onScroll: (e: MouseEvent) => void;
};

type GetItemPropsParams = {
  index: number;
  // top of the row from the start of the list, without offsetBefore
  offset: number;
  offsetBefore?: number;
  offsetAfter?: number;
};

type ScrollCallbackState = IndexesType & {
  scrollTop: number;
  // only with dynamicHeight
  anchor?: Anchor | null;
};

export type Props = Readonly<DefaultProps> &
  ComponentType & {
    // change to fire render
    id?: any;
    // DOM element that wraps the list of items.
    //
    // This is used to calculate the viewport dimensions and to handle scroll events.
    wrapElem: Element | null;
    // height of each item in the list.
    //
    // With dynamicHeight it is the default (minimum) height of rows that are
    // not measured yet.
    itemHeight: number;
    // rows have different heights: each rendered row is wrapped in a
    // positioned element that is measured with a ResizeObserver. renderItem
    // then gets the props without the positioning style.
    dynamicHeight?: boolean;
    // stable key of the row at `index` (e.g. a message id). Measured heights
    // are kept by key, and when itemsCount/totalCount/id change the row at the
    // top of the viewport stays in place (e.g. after prepending older rows).
    getItemKey?: (index: number) => ItemKey;
    // dynamicHeight: open with the row `key` at `offset` px above the viewport
    // top. Rows above it count at itemHeight until they are measured.
    initialAnchor?: { key: ItemKey; offset?: number };
    // dynamicHeight: keep the scroll at the bottom when it was there before
    // rows grew or were added (e.g. a streamed reply).
    stickToBottom?: boolean;
    // Number of items to be rendered in the list.
    itemsCount: number;
    // total number of items in the list
    totalCount: number;
    // number of items to be rendered before and after the visible viewport.
    overlapCount?: number;
    // number of items to be rendered at a time.
    //
    // used to determine when the list has been scrolled to the end.
    pageSize?: number;
    // number of items to be rendered before the visible viewport.
    offsetBefore?: number;
    // number of items to be rendered after the visible viewport.
    offsetAfter?: number;
    // initial scroll position of the list.
    initialScrollTop?: number;
    // current scroll position of the list.
    scrollTop?: number;
    // called when the list is scrolled.
    onScroll?: (args: ScrollCallbackState) => void;
    // called when the list has been scrolled to the end.
    onScrollEnd?: () => void;
    // function that renders the list of items
    children: (props: RenderProps) => ReactNode;
    // function that renders an individual item in the list
    renderItem: (props: ItemProps) => ReactElement;
    // function that returns an object containing any additional props to be passed to each item in the list, based on the item index and any offsets.
    getItemProps: (params: GetItemPropsParams) => Record<string, any>;
  };

export type ViewProps = Omit<Props, 'children' | 'wrapElem' | 'getItemProps'>;
