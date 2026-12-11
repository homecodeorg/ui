import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  ComponentType,
} from 'react';

import { Spinner } from '../Spinner/Spinner';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import * as T from './Lazy.types';
import { Flex } from 'uilib/components/Flex/Flex';

export type LazyProps = T.Props;

type Entry =
  | { status: 'loading'; promise: Promise<T.ImportData> }
  | { status: 'loaded'; data: T.ImportData }
  | { status: 'error'; error: unknown };

// Keyed by the `id` prop or by the loader's source, never by the function
// itself: an inline `() => import(...)` is a new function on every render.
const CACHE = new Map<string, Entry>();

export function getLazyKey(loader: T.Loader, id?: string) {
  return id ?? loader?.toString();
}

function load(key: string, loader: T.Loader): Entry {
  const cached = CACHE.get(key);
  if (cached && cached.status !== 'error') return cached;

  const entry: Entry = {
    status: 'loading',
    promise: Promise.resolve()
      .then(() => loader())
      .then(
        data => {
          CACHE.set(key, { status: 'loaded', data });
          return data;
        },
        error => {
          // Not cached as loaded, so the next mount or a retry loads again.
          CACHE.set(key, { status: 'error', error });
          throw error;
        }
      ),
  };

  CACHE.set(key, entry);
  return entry;
}

/** Drops cached modules (all, or one key). Mostly for tests. */
export function clearLazyCache(key?: string) {
  if (key === undefined) CACHE.clear();
  else CACHE.delete(key);
}

function useLazy(loader: T.Loader, id: string | undefined, delay: number) {
  const key = getLazyKey(loader, id);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [attempt, setAttempt] = useState(0);
  // The load attempt whose placeholder delay has passed.
  const [delayPassedFor, setDelayPassedFor] = useState<string | null>(null);
  const token = `${attempt}:${key}`;

  // Read the cache during render, so a cached module renders on the first
  // pass and a new key never shows the previous key's module.
  const entry = CACHE.get(key);
  const data = entry?.status === 'loaded' ? entry.data : undefined;
  const error = entry?.status === 'error' ? entry.error : undefined;
  const loading = !data && !error;

  useEffect(() => {
    if (CACHE.get(key)?.status === 'loaded') return;

    let active = true;
    const current = load(key, loaderRef.current);

    if (current.status === 'loading') {
      current.promise.then(
        () => active && rerender(),
        () => active && rerender()
      );
    } else {
      rerender();
    }

    return () => {
      active = false;
    };
  }, [key, attempt]);

  // Placeholder delay: show nothing for `delay` ms, then the placeholder
  // until the module arrives, so fast loads don't flash a spinner.
  const delayPassed = delay <= 0 || delayPassedFor === token;

  useEffect(() => {
    if (!loading || delayPassed) return;

    const timer = setTimeout(() => setDelayPassedFor(token), delay);
    return () => clearTimeout(timer);
  }, [token, loading, delayPassed, delay]);

  const retry = useCallback(() => {
    clearLazyCache(key);
    setAttempt(n => n + 1);
  }, [key]);

  return { loading, delayPassed, data, error, retry };
}

export function Lazy(props: T.Props) {
  const {
    id,
    progressElem,
    errorElem,
    loader,
    render,
    children,
    hideSpinner,
    spinnerTimeout = 500,
    size = 'm',
    ...restProps
  } = props;

  const { loading, delayPassed, data, error, retry } = useLazy(
    loader,
    id,
    spinnerTimeout
  );

  if (error) {
    if (typeof errorElem === 'function') return <>{errorElem(retry, error)}</>;
    if (errorElem !== undefined) return <>{errorElem}</>;

    return (
      <Flex
        justifyContent="center"
        alignItems="center"
        flexGrow={1}
        width="100%"
        height="100%"
      >
        <Button
          size={size}
          variant="clear"
          square
          onClick={retry}
          aria-label="Retry"
          title="Retry"
        >
          <Icon type="redo" size={size} />
        </Button>
      </Flex>
    );
  }

  if (loading) {
    if (hideSpinner || !delayPassed) return null;

    return (
      <>
        {progressElem ?? (
          <Flex
            justifyContent="center"
            alignItems="center"
            flexGrow={1}
            width="100%"
            height="100%"
          >
            <Spinner size={size} />
          </Flex>
        )}
      </>
    );
  }

  const DefaultNode = data?.default as ComponentType<any> | undefined;

  if (render) return <>{render(data!)}</>;
  if (typeof children === 'function') return <>{children(data!)}</>;
  if (DefaultNode) return <DefaultNode {...restProps} />;

  return <>{children}</>;
}
