/// <reference path="./types.d.ts" />
import type { TooltipDirection } from './TooltipCore';
import { Suspense, lazy } from 'react';

import { TooltipSimple } from './TooltipSimple';

export interface TooltipProps {
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
  content?: React.ReactNode;
  /** Milliseconds to wait after hover/focus before the tooltip appears. Leaving cancels it; hiding is never delayed. */
  delay?: number;
  direction?: TooltipDirection;
  blur?: boolean;
  /** Show a small arrow on the side facing the trigger, pointing at its center. Ignored with `overTrigger`. */
  tail?: boolean;
  disabled?: boolean;
  overTrigger?: boolean;
}

declare module 'react' {
  interface HTMLAttributes<T> {
    popover?: string;
  }
}

const LazyTooltipOverTrigger = lazy(() => import('./TooltipOverTrigger'));

export const Tooltip = ({
  className,
  contentClassName,
  children,
  content,
  delay = 0,
  direction = 'top',
  blur = false,
  tail = false,
  disabled = false,
  overTrigger = false,
}: TooltipProps) => {
  if (disabled || !content) return <>{children}</>;

  if (overTrigger) {
    return (
      <Suspense fallback={<>{children}</>}>
        <LazyTooltipOverTrigger
          className={className}
          contentClassName={contentClassName}
          content={content}
          delay={delay}
          direction={direction}
          blur={blur}
        >
          {children}
        </LazyTooltipOverTrigger>
      </Suspense>
    );
  }

  return (
    <TooltipSimple
      className={className}
      contentClassName={contentClassName}
      content={content}
      delay={delay}
      direction={direction}
      blur={blur}
      tail={tail}
    >
      {children}
    </TooltipSimple>
  );
};
