import { useCallback, useEffect, useRef } from 'react';

import { createStepGlide } from '../../tools/stepGlide';

// Distance (px) from the bottom still treated as "at the bottom".
export const AUTO_SCROLL_BOTTOM_EPS = 8;
// After a user input, scroll events within this window (ms) are attributed to the user.
const USER_INPUT_WINDOW = 200;

const USER_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

const getMaxTop = (el: HTMLElement) => el.scrollHeight - el.clientHeight;

export const isAtBottom = (el: HTMLElement, eps = AUTO_SCROLL_BOTTOM_EPS) =>
  getMaxTop(el) - el.scrollTop <= eps;

type Params = {
  enabled: boolean;
  innerRef: React.RefObject<HTMLDivElement>;
  // True while the custom scrollbar thumb is dragged.
  isDraggingRef: React.MutableRefObject<boolean>;
};

/**
 * Keeps the scroll pinned to the bottom while content grows.
 * Follows only when the user is at the bottom; scrolling away pauses it,
 * returning to the bottom resumes it.
 * Speed is driven by the growth delta of the current burst and the remaining
 * distance, and is eased every frame so speed changes stay smooth.
 */
export function useAutoScroll({ enabled, innerRef, isDraggingRef }: Params) {
  const isFollowingRef = useRef(true);
  const userActiveUntilRef = useRef(0);
  const isTouchingRef = useRef(false);
  // Pinned to the bottom once: later enables glide there instead of jumping.
  const pinnedRef = useRef(false);

  const rafRef = useRef<number | null>(null);
  // Last scrollTop written by the loop.
  const posRef = useRef(0);
  const glideRef = useRef(createStepGlide());

  const isUserActive = (now: number) =>
    isTouchingRef.current ||
    isDraggingRef.current ||
    now < userActiveUntilRef.current;

  // Start over from where the list is now: no motion carried over.
  const resetMotion = (el: HTMLElement) => {
    posRef.current = el.scrollTop;
    glideRef.current.reset(el.scrollTop);
  };

  const stop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  const frame = (now: number) => {
    rafRef.current = null;
    const el = innerRef.current;
    if (!el || !enabled || !isFollowingRef.current) return;
    const glide = glideRef.current;

    // Layout moved the scroll (rows above re-measured, content clamped):
    // carry the glide over by the same amount, keeping its speed.
    const moved = el.scrollTop - posRef.current;
    if (Math.abs(moved) > 2) {
      glide.shift(moved);
      posRef.current = el.scrollTop;
    }

    if (isUserActive(now)) {
      resetMotion(el);
      schedule();
      return;
    }

    // The bottom moves in steps (a new message, a wrapped line); the glide
    // turns them into an even pace instead of stop-and-go.
    const maxTop = Math.max(0, getMaxTop(el));
    glide.clampMax(maxTop);
    const pos = Math.min(glide.step(now, maxTop), maxTop);
    if (Math.abs(pos - posRef.current) > 0.01) {
      posRef.current = pos;
      el.scrollTop = pos;
    }

    if (!glide.settled) schedule();
  };

  const schedule = () => {
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(frame);
  };

  const wake = useCallback(() => {
    const el = innerRef.current;
    if (!enabled || !el || !isFollowingRef.current) return;
    if (rafRef.current !== null) return;

    schedule();
  }, [enabled]);

  const setFollowing = (value: boolean) => {
    const el = innerRef.current;
    if (isFollowingRef.current === value) return;

    isFollowingRef.current = value;
    if (!el) return;

    resetMotion(el);
    if (value) wake();
    else stop();
  };

  const markUserInput = () => {
    userActiveUntilRef.current = performance.now() + USER_INPUT_WINDOW;
  };

  // Called by Scroll on every scroll event of the inner element
  const onScroll = useCallback(() => {
    const el = innerRef.current;
    if (!enabled || !el) return;
    if (!isUserActive(performance.now())) return;

    // keep attributing momentum scroll to the user
    markUserInput();
    setFollowing(isAtBottom(el));
  }, [enabled]);

  const scrollToBottom = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;

    userActiveUntilRef.current = 0;
    if (!isFollowingRef.current) {
      isFollowingRef.current = true;
      resetMotion(el);
    }
    wake();
  }, [wake]);

  // Thumb drag released – decide by position
  const onDragEnd = useCallback(() => {
    const el = innerRef.current;
    if (!enabled || !el) return;
    setFollowing(isAtBottom(el));
  }, [enabled]);

  // User input listeners
  useEffect(() => {
    const el = innerRef.current;
    if (!enabled || !el) return;

    const onWheel = (e: WheelEvent) => {
      markUserInput();
      if (e.deltaY < 0) setFollowing(false);
    };
    const onTouchStart = () => {
      isTouchingRef.current = true;
      markUserInput();
    };
    const onTouchMove = () => {
      markUserInput();
      if (!isAtBottom(el)) setFollowing(false);
    };
    const onTouchEnd = () => {
      isTouchingRef.current = false;
      markUserInput();
      setFollowing(isAtBottom(el));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!USER_KEYS.has(e.key)) return;
      markUserInput();
      if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) setFollowing(false);
    };

    const passive = { passive: true } as const;
    el.addEventListener('wheel', onWheel, passive);
    el.addEventListener('touchstart', onTouchStart, passive);
    el.addEventListener('touchmove', onTouchMove, passive);
    el.addEventListener('touchend', onTouchEnd, passive);
    el.addEventListener('touchcancel', onTouchEnd, passive);
    el.addEventListener('keydown', onKeyDown);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);

  // Content growth observers
  useEffect(() => {
    const el = innerRef.current;
    if (!enabled || !el) return;

    // Start pinned to the bottom. Turned on again later (the user sends a
    // message while scrolled up), it glides down from where the list is.
    isFollowingRef.current = true;
    if (!pinnedRef.current) el.scrollTop = getMaxTop(el);
    pinnedRef.current = true;
    resetMotion(el);
    wake();

    // The viewport itself resized (window resize, mobile keyboard): when
    // following, jump to the new bottom in this same frame instead of gliding
    // there, so the last message stays put next to the prompt.
    let lastClientHeight = el.clientHeight;
    const resizeObserver = new ResizeObserver(() => {
      const clientHeight = el.clientHeight;
      if (clientHeight !== lastClientHeight) {
        lastClientHeight = clientHeight;
        if (isFollowingRef.current && !isUserActive(performance.now())) {
          el.scrollTop = getMaxTop(el);
          resetMotion(el);
        }
      }
      wake();
    });
    const observeChildren = () => {
      resizeObserver.disconnect();
      resizeObserver.observe(el);
      Array.from(el.children).forEach(child => resizeObserver.observe(child));
    };
    const mutationObserver = new MutationObserver(mutations => {
      if (mutations.some(m => m.type === 'childList' && m.target === el)) {
        observeChildren();
      }
      wake();
    });

    observeChildren();
    mutationObserver.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      stop();
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [enabled, wake]);

  return { onScroll, onDragEnd, scrollToBottom };
}
