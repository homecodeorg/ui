import {
  Component,
  createRef,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createStore } from 'justorm/react';
import Time from 'uilib/tools/time';
import compare from 'compareq';
import cn from 'classnames';
import { Button } from 'uilib/components/Button/Button';
import { Icon } from 'uilib/components/Icon/Icon';
import { Spinner } from 'uilib/components/Spinner/Spinner';
import { VideoPlayer } from 'uilib/components/VideoPlayer/VideoPlayer';
import throttle from 'uilib/tools/throttle';
import { circularSlice } from 'uilib/tools/array';
import { omit } from 'uilib/tools/object';

import S from './Gallery.styl';
import * as T from './Gallery.types';
import { Lazy } from '../Lazy/Lazy';

export type { GalleryItem } from './Gallery.types';

export function normalizeGalleryItem(item: T.GalleryItem): {
  src: string;
  kind: 'image' | 'video';
} {
  if (typeof item === 'string') return { src: item, kind: 'image' };
  return { src: item.src, kind: item.kind ?? 'image' };
}

type NormalizedItem = ReturnType<typeof normalizeGalleryItem>;

const THRESHOLD = 50;
const DURATION = 200;
const DIR_NAME = {
  '1': 'left',
  '-1': 'right',
};

type Direction = -1 | 1;

type GalleryStoreTarget = {
  items: NormalizedItem[];
  movingDirection: number;
  isDragging: boolean;
};

function galleryStoreTarget(store: unknown): GalleryStoreTarget {
  const o = store as { originalObject?: GalleryStoreTarget };
  if (o.originalObject == null) {
    throw new Error('Gallery: justorm store missing originalObject');
  }
  return o.originalObject;
}

function getInitialState(items: NormalizedItem[], startIndex) {
  return circularSlice(items, startIndex, 3);
}

function Arr({ className, size, icon, ...rest }) {
  return (
    <Button
      className={cn(S.arr, className)}
      size={size}
      variant="clear"
      {...rest}
    >
      <Icon type={icon} size={size} />
    </Button>
  );
}

function VideoItem({
  src,
  size,
  isActive,
}: {
  src: string;
  size: T.Props['size'];
  isActive: boolean;
}) {
  return (
    <div className={cn(S.item, S.videoItem)}>
      <VideoPlayer
        src={src}
        size={size}
        storageKey={`Gallery:${src}`}
        isActive={isActive}
        className={S.video}
      />
    </div>
  );
}

function Item({
  src,
  kind,
  size,
  isActive,
}: {
  src: string;
  kind: 'image' | 'video';
  size: T.Props['size'];
  isActive: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [isError, setIsError] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useLayoutEffect(() => {
    if (kind === 'video') return;

    const img = imgRef.current;
    if (!img || isError) return;

    let cancelled = false;
    const notify = () => {
      if (!cancelled) setLoaded(true);
    };

    // Cached images may never fire `load` after mount; `decode()` covers that path.
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      notify();
      return () => {
        cancelled = true;
      };
    }

    if (typeof img.decode === 'function') {
      img
        .decode()
        .then(notify)
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    requestAnimationFrame(() => {
      if (
        !cancelled &&
        img.complete &&
        (img.naturalWidth > 0 || img.naturalHeight > 0)
      )
        notify();
    });

    return () => {
      cancelled = true;
    };
  }, [src, isError, kind]);

  if (kind === 'video') {
    return <VideoItem src={src} size={size} isActive={isActive} />;
  }

  return (
    <div className={S.item}>
      {isError ? (
        <Icon type="brokenImage" className={S.brokenImage} />
      ) : (
        <>
          <img
            ref={imgRef}
            src={src}
            alt=""
            className={cn(S.image, loaded && S.imageLoaded)}
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setIsError(true)}
          />
          {!loaded && <Spinner size={size} />}
        </>
      )}
    </div>
  );
}

export class Gallery extends Component<T.Props> {
  store;
  items: NormalizedItem[];
  index = 0;
  timers = Time.create();
  startX = null;

  innerRef = createRef<HTMLDivElement>();

  static defaultProps = {
    size: 'm',
    animation: true,
    startIndex: 0,
  };

  constructor(props) {
    super(props);

    const { startIndex } = props;

    this.recenter();
    this.index = startIndex;
    this.store = createStore(this, {
      items: this.getStateItems(),
      movingDirection: 0,
      isDragging: false,
    });
  }

  componentDidMount() {
    this.init();
  }

  componentWillUnmount() {
    this.timers.clear();
  }

  componentDidUpdate(prevProps) {
    const { items, startIndex } = this.props;

    if (
      prevProps.startIndex !== startIndex ||
      !compare(prevProps.items, items)
    ) {
      this.index = startIndex;
      this.recenter();
      const next = this.getStateItems();
      Object.assign(galleryStoreTarget(this.store), { items: next });
      this.setState({});
    }
  }

  get normalizedItems(): NormalizedItem[] {
    return this.props.items.map(normalizeGalleryItem);
  }

  getStateItems() {
    return this.isSingle()
      ? [this.normalizedItems[0]]
      : getInitialState(this.items, this.index);
  }

  recenter() {
    const [...items] = this.normalizedItems;
    this.items = [items.pop(), ...items];
  }

  init() {
    const { items } = this.store;

    if (items.length > 1) this.subscribe();
  }

  subscribe() {
    document.addEventListener('keydown', this.onKeyDown);
  }

  isSingle = () => this.props.items.length < 2;

  onKeyDown = e => {
    if (this.isSingle()) return;

    if (e.key === 'ArrowRight') {
      e.stopPropagation();
      return this.move(-1);
    }

    if (e.key === 'ArrowLeft') {
      e.stopPropagation();
      return this.move(1);
    }
  };

  onPointerDown = e => {
    // Pointer on a video belongs to the player (seek, play, volume), not swipe.
    if ((e.target as HTMLElement).closest?.(`.${S.video}`)) return;

    this.startX = e.pageX;
  };

  onPointerMove = e => {
    if (this.startX === null) return;

    const delta = this.getDelta(e);

    if (Math.abs(delta) < THRESHOLD) return;

    this.store.isDragging = true;
    this.setTransformDelta(delta);
  };

  onPointerUp = e => {
    if (!this.startX) return;

    const delta = this.getDelta(e);

    this.startX = null;

    if (!this.store.isDragging || !delta) return;

    this.store.isDragging = false;

    const dir = delta / Math.abs(delta);

    this.move(dir as Direction);
  };

  getDelta = e => e.pageX - this.startX;

  setTransformDelta = (delta: number) => {
    this.innerRef.current.style.transform = `translateX(calc(-100% / 3 + ${delta}px))`;
  };

  removeTransformDelta = () => {
    this.innerRef.current.style.transform = '';
  };

  move = throttle(function (direction: Direction) {
    const { animation } = this.props;

    this.store.isDragging = false;
    this.startX = null;

    if (!animation) return this.switch(direction);

    this.store.movingDirection = direction;
    this.timers.clear();
    this.timers.after(DURATION, () => this.switch(direction));
  }, DURATION) as (direction: Direction) => void;

  switch(direction: Direction) {
    this.index += direction * -1;
    const nextItems = circularSlice(this.items, this.index, 3);
    // justorm v3: proxy set skips when compareq sees no change; bypass via originalObject.
    Object.assign(galleryStoreTarget(this.store), {
      items: nextItems,
      movingDirection: 0,
    });
    this.removeTransformDelta();
    this.setState({});

    const { onChange } = this.props;
    const active = this.items[this.index];

    onChange?.(this.index, active.src);
  }

  render() {
    const {
      className,
      size,
      showArrows,
      showDots,
      initialBounce,
      cover,
      ...rest
    } = this.props;
    const { items, movingDirection, isDragging } = this.store;
    const dirName = DIR_NAME[movingDirection];
    const isSingle = this.isSingle();
    const isVideoActive = items[isSingle ? 0 : 1]?.kind === 'video';

    const props = omit(rest, ['items', 'onChange', 'animation', 'startIndex']);
    const classes = cn(
      S.root,
      isSingle && S.single,
      cover && S.cover,
      className
    );
    const innerClasses = cn(
      S.inner,
      initialBounce && S.initialBounce,
      S[dirName]
    );

    if (!isSingle) {
      props.onPointerDown = this.onPointerDown;
      props.onPointerMove = this.onPointerMove;

      if (isDragging) {
        props.onPointerUp = this.onPointerUp;
        props.onPointerLeave = this.onPointerUp;
      }
    }

    return (
      <div className={classes} {...props}>
        <div className={innerClasses} ref={this.innerRef}>
          {items.map((item, i) => (
            <Item
              key={`${i}_${item.src}_${item.kind}`}
              src={item.src}
              kind={item.kind}
              size={size}
              isActive={isSingle ? i === 0 : i === 1}
            />
          ))}
        </div>

        {!isSingle && showArrows && !isDragging && !isVideoActive && (
          <>
            <Arr
              className={S.left}
              size={size}
              icon="chevronLeft"
              onClick={() => this.move(1)}
            />
            <Arr
              className={S.right}
              size={size}
              icon="chevronRight"
              onClick={() => this.move(-1)}
            />
          </>
        )}

        {showDots && (
          <Lazy
            hideSpinner
            loader={() => import('./Dots/Dots')}
            // @ts-ignore
            index={this.index % this.props.items.length}
            count={this.props.items.length}
          />
        )}
      </div>
    );
  }
}
