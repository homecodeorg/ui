import { forwardRef } from 'react';
import cn from 'classnames';

import { Scroll } from 'uilib/components/Scroll/Scroll';
import List from './List';

import type { Props as ScrollProps } from '../../Scroll/Scroll.types';
import type { Props as ListProps } from './List';

import S from './ListScroll.styl';

type Props = ListProps & {
  scrollProps: Omit<ScrollProps, 'children'>;
};

function ListScroll({ scrollProps, ...rest }: Props, ref) {
  const innerClassName = cn(
    scrollProps.x && S.x,
    scrollProps.y && S.y,
    scrollProps.innerClassName
  );
  const props = {
    ...scrollProps,
    innerClassName,
  };

  return (
    <List
      ref={ref}
      {...rest}
      customWrapElem={{
        // @ts-ignore
        component: Scroll,
        props,
        // @ts-ignore
        getRef: ref => ref.innerElem,
      }}
    />
  );
}

// ref gives List's getAnchor / scrollToIndex / scrollToKey
export default forwardRef<List, Props>(ListScroll);
