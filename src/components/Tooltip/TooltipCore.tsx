/// <reference path="./types.d.ts" />
import { useRef } from 'react';
import S from './Tooltip.styl';
import cn from 'classnames';

/**
 * Where the tooltip opens. The corner ones open below/above the trigger, from its left edge to the
 * right (`bottom-right`, `top-right`) or from its right edge to the left (`bottom-left`, `top-left`).
 */
export type TooltipDirection =
  | 'top'
  | 'top-right'
  | 'top-left'
  | 'bottom'
  | 'bottom-right'
  | 'bottom-left'
  | 'left'
  | 'right';

export interface TooltipPositionSetupOptions {
  triggerRef: React.RefObject<HTMLDivElement | null>;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  content?: React.ReactNode;
  delay: number;
  direction: TooltipDirection;
}

export interface TooltipCoreProps {
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
  content?: React.ReactNode;
  delay?: number;
  direction?: TooltipDirection;
  blur?: boolean;
  tail?: boolean;
  tooltipExtraClass?: string;
  dataDirection?: TooltipDirection;
  usePositionSetup: (options: TooltipPositionSetupOptions) => void;
}

export const TooltipCore = ({
  className,
  contentClassName,
  children,
  content,
  delay = 0,
  direction = 'top',
  blur = false,
  tail = false,
  tooltipExtraClass,
  dataDirection = direction,
  usePositionSetup,
}: TooltipCoreProps) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  usePositionSetup({
    triggerRef,
    tooltipRef,
    content,
    delay,
    direction,
  });

  return (
    <>
      <div ref={triggerRef} className={cn(S.trigger, className)}>
        {children}
      </div>
      <div
        ref={tooltipRef}
        popover="manual"
        className={cn(
          S.tooltip,
          blur && S.blur,
          tail && S.withTail,
          tooltipExtraClass,
          contentClassName
        )}
        data-direction={dataDirection}
      >
        {content}
      </div>
    </>
  );
};
