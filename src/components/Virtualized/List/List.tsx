import {
  Component,
  createRef,
  ReactElement,
  ReactNode,
  RefObject,
} from 'react';
import { createStore } from 'justorm/react';
import Time from 'timen';
import { number } from 'uilib/tools';
import { omit } from 'uilib/tools/object';

import Virtualized from '../Virtualized';
import * as T from '../Virtualized.types';
import S from './List.styl';

const { zero } = number;
const CONTENT_BEFORE_SIZE_CHECK_TIMEOUT = 300;

type CustomWrapElemParams = {
  component: typeof Component;
  props: object;
  getRef: (ref: RefObject<ReactElement>) => Element;
};

export type Props = Omit<T.ViewProps, 'wrapElem' | 'children'> & {
  contentBefore?: ReactNode;
  contentAfter?: ReactNode;
  // customWrapElem?: (props) => ReactNode;
  customWrapElem?: CustomWrapElemParams;
};

class List extends Component<Props> {
  store;
  wrapElem: Element;
  contentBeforeElem;
  contentAfterElem;
  timers = Time.create();
  virtualized = createRef<Virtualized>();
  unsubscribeContentBeforeResize;

  constructor(props) {
    super(props);

    this.store = createStore(this, {
      mounted: false,
      contentBeforeHeight: 0,
      hasWrap: false,
    });

    // this.wrapElem = createRef<HTMLDivElement>();
    this.contentBeforeElem = createRef<HTMLDivElement>();
    this.contentAfterElem = createRef<HTMLDivElement>();
  }

  componentDidMount() {
    // update, to pass actual wrapElem to Virtualized props
    // this.store.mounted = true;

    if (this.props.contentBefore) {
      this.subscribeContentBeforeResize();
      this.checkContentBeforeHeight();
    }
  }

  componentDidUpdate(prevProps) {
    const { contentBefore } = this.props;

    if (!prevProps.contentBefore && contentBefore)
      this.subscribeContentBeforeResize();

    if (prevProps.contentBefore && !contentBefore)
      this.unsubscribeContentBeforeResize?.();
  }

  subscribeContentBeforeResize() {
    this.unsubscribeContentBeforeResize = Time.every(
      CONTENT_BEFORE_SIZE_CHECK_TIMEOUT,
      this.checkContentBeforeHeight
    );
  }

  checkContentBeforeHeight = () => {
    const elem = this.contentBeforeElem.current;

    if (!elem) return;

    const { offsetHeight } = elem;

    if (offsetHeight !== this.store.contentBeforeHeight)
      this.store.contentBeforeHeight = offsetHeight;
  };

  getProps() {
    const props = omit(this.props, [
      'contentBefore',
      'contentAfter',
      'customWrapElem',
    ]);
    const { contentBeforeHeight } = this.store;

    const offsetBefore =
      zero(contentBeforeHeight) + zero(this.props.offsetBefore);
    const offsetAfter =
      zero(this.contentAfterElem.current?.offsetHeight) +
      zero(this.props.offsetAfter);

    if (offsetBefore) props.offsetBefore = offsetBefore;
    if (offsetAfter) props.offsetAfter = offsetAfter;

    return props;
  }

  getItemProps = ({ offset, offsetBefore }) => ({
    className: S.item,
    style: { top: zero(offsetBefore) + offset },
  });

  /** Row at the top of the viewport (dynamicHeight). */
  getAnchor() {
    return this.virtualized.current?.getAnchor() ?? null;
  }

  scrollToIndex(index: number, offset = 0) {
    this.virtualized.current?.scrollToIndex(index, offset);
  }

  scrollToKey(key: T.ItemKey, offset = 0) {
    return this.virtualized.current?.scrollToKey(key, offset) ?? false;
  }

  onWrapRef = (ref: Element) => {
    if (!ref) return;

    // @ts-ignore
    this.wrapElem = this.props.customWrapElem?.getRef?.(ref) || ref;
    if (!this.store.hasWrap) {
      this.store.hasWrap = true;
      this.forceUpdate();
    }
  };

  renderLayout = ({ state, items, ...rest }) => {
    const { contentBefore, contentAfter, customWrapElem } = this.props;
    const { height, offsetAfter } = state;
    const { contentBeforeHeight } = this.store;
    const props = omit(rest, [
      'contentBefore',
      'contentAfter',
      'scrollTop',
      'itemHeight',
      'itemsCount',
      'totalCount',
      'overlapCount',
      'onScrollEnd',
      'renderItem',
      'wrapElem',
      'getItemProps',
      'offsetAfter',
      'offsetBefore',
    ]);

    const content = (
      <>
        {contentBefore && (
          <div ref={this.contentBeforeElem} key="contentBefore">
            {contentBefore}
          </div>
        )}
        <div
          className={S.gap}
          style={{ height: height - contentBeforeHeight }}
          key="gap"
        />
        {items}
        {contentAfter && (
          <div
            className={S.contentAfter}
            ref={this.contentAfterElem}
            style={{ top: height - zero(offsetAfter) }}
            key="contentAfter"
          >
            {contentAfter}
          </div>
        )}
      </>
    );

    let Elem = 'div' as typeof Component | string;

    if (customWrapElem) {
      Elem = customWrapElem.component;
      Object.assign(props, customWrapElem?.props);
      const prevOnInnerRef = props.onInnerRef;
      props.onInnerRef = (el: Element | null) => {
        if (el) {
          this.wrapElem = el;
          if (!this.store.hasWrap) this.store.hasWrap = true;
          this.forceUpdate();
        }
        prevOnInnerRef?.(el);
      };
    }

    return (
      <Elem {...props} ref={this.onWrapRef}>
        {content}
      </Elem>
    );
  };

  render() {
    return (
      <Virtualized
        ref={this.virtualized}
        {...this.getProps()}
        wrapElem={this.wrapElem}
        getItemProps={this.getItemProps}
      >
        {this.renderLayout}
      </Virtualized>
    );
  }
}

export default List;
