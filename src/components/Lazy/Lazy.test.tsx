import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { Lazy, clearLazyCache } from './Lazy';

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const mod = (text: string) => ({ default: () => <div>{text}</div> });

const flush = () => act(async () => {});

describe('Lazy', () => {
  beforeEach(() => {
    clearLazyCache();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  test('shows nothing first, then the placeholder until loaded', async () => {
    const d = deferred<any>();
    render(<Lazy id="a" loader={() => d.promise} spinnerTimeout={500} />);

    expect(screen.queryByTestId('spinner')).toBeNull();

    act(() => {
      jest.advanceTimersByTime(499);
    });
    expect(screen.queryByTestId('spinner')).toBeNull();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.getByTestId('spinner')).toBeInTheDocument();

    // Still loading long after: placeholder stays.
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('spinner')).toBeInTheDocument();

    d.resolve(mod('loaded'));
    await flush();
    expect(screen.queryByTestId('spinner')).toBeNull();
    expect(screen.getByText('loaded')).toBeInTheDocument();
  });

  test('an inline loader is called once across re-renders and remounts', async () => {
    const calls = jest.fn();
    const Page = ({ n }: { n: number }) => (
      <Lazy
        // @ts-ignore extra props go to the loaded component
        n={n}
        loader={() => {
          calls();
          return Promise.resolve(mod('page'));
        }}
      />
    );

    const { rerender, unmount } = render(<Page n={1} />);
    await flush();
    rerender(<Page n={2} />);
    rerender(<Page n={3} />);
    await flush();
    unmount();

    render(<Page n={4} />);
    // Cached: renders on the first pass, no loading state.
    expect(screen.getByText('page')).toBeInTheDocument();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  test('a failed load shows a retry that loads again', async () => {
    let fail = true;
    const loader = jest.fn(() =>
      fail ? Promise.reject(new Error('chunk 404')) : Promise.resolve(mod('ok'))
    );

    render(<Lazy id="b" loader={loader} />);
    await flush();

    const retry = screen.getByRole('button', { name: 'Retry' });
    fail = false;
    fireEvent.click(retry);
    await flush();

    expect(screen.getByText('ok')).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('errorElem gets retry and the error', async () => {
    render(
      <Lazy
        id="c"
        loader={() => Promise.reject(new Error('gone'))}
        errorElem={(retry, error) => (
          <button onClick={retry}>{(error as Error).message}</button>
        )}
      />
    );
    await flush();
    expect(screen.getByText('gone')).toBeInTheDocument();
  });

  test('a new loader never renders the previous module', async () => {
    const second = deferred<any>();
    const { rerender } = render(
      <Lazy id="one" loader={() => Promise.resolve(mod('first'))} />
    );
    await flush();
    expect(screen.getByText('first')).toBeInTheDocument();

    rerender(<Lazy id="two" loader={() => second.promise} />);
    expect(screen.queryByText('first')).toBeNull();

    second.resolve(mod('second'));
    await flush();
    expect(screen.getByText('second')).toBeInTheDocument();
  });

  test('uses no animation frames for the delay', () => {
    const raf = jest.spyOn(window, 'requestAnimationFrame');
    render(<Lazy id="d" loader={() => new Promise(() => {})} />);
    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(raf).not.toHaveBeenCalled();
    raf.mockRestore();
  });
});
