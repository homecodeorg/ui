/// <reference path="./types.d.ts" />
import { useEffect, useRef } from 'react';
import { TooltipCore, TooltipPositionSetupOptions } from './TooltipCore';
import type { TooltipProps } from './Tooltip';
import {
  applyTriggerTextStyles,
  clearTriggerTextStyles,
  getTextStyleSource,
  TOOLTIP_TEXT_STYLE_PROPS,
} from './tooltipTextStyles';
import { setTailPosition } from './tooltipTail';

function isPopoverOpen(el: HTMLElement) {
  try {
    return el.matches(':popover-open');
  } catch {
    return false;
  }
}

const useSimplePositionSetup = ({
  triggerRef,
  tooltipRef,
  content,
  delay,
  direction,
}: TooltipPositionSetupOptions) => {
  const timeoutRef = useRef<number>();

  useEffect(() => {
    const trigger = triggerRef.current;
    const tooltip = tooltipRef.current;
    if (!trigger || !tooltip) return;

    const positionTooltip = () => {
      // Measure from the corner: an old left near the viewport edge squeezes the
      // width, wraps the text and makes the tooltip sit too high.
      tooltip.style.left = '0px';
      tooltip.style.top = '0px';

      const rect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();

      let top = 0;
      let left = 0;

      switch (direction) {
        case 'top':
          top = rect.top - tooltipRect.height - 8;
          left = rect.left + rect.width / 2 - tooltipRect.width / 2;
          break;
        case 'bottom':
          top = rect.bottom + 8;
          left = rect.left + rect.width / 2 - tooltipRect.width / 2;
          break;
        case 'bottom-right':
          top = rect.bottom + 8;
          left = rect.left;
          break;
        case 'bottom-left':
          top = rect.bottom + 8;
          left = rect.right - tooltipRect.width;
          break;
        case 'top-right':
          top = rect.top - tooltipRect.height - 8;
          left = rect.left;
          break;
        case 'top-left':
          top = rect.top - tooltipRect.height - 8;
          left = rect.right - tooltipRect.width;
          break;
        case 'left':
          top = rect.top + rect.height / 2 - tooltipRect.height / 2;
          left = rect.left - tooltipRect.width - 8;
          break;
        case 'right':
          top = rect.top + rect.height / 2 - tooltipRect.height / 2;
          left = rect.right + 8;
          break;
      }

      const padding = 10;
      left = Math.max(
        padding,
        Math.min(left, window.innerWidth - tooltipRect.width - padding)
      );
      top = Math.max(
        padding,
        Math.min(top, window.innerHeight - tooltipRect.height - padding)
      );

      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;

      setTailPosition(tooltip, rect, tooltipRect, left, top);
    };

    const show = () => {
      applyTriggerTextStyles(
        tooltip,
        getTextStyleSource(trigger),
        TOOLTIP_TEXT_STYLE_PROPS
      );
      tooltip.showPopover?.();
      positionTooltip();
    };

    const showTooltip = () => {
      // mouseenter + focusin both land here: keep a single pending show, so an
      // orphaned timer can't open the tooltip after the pointer has left.
      clearTimeout(timeoutRef.current);
      if (isPopoverOpen(tooltip)) return;
      timeoutRef.current = window.setTimeout(show, delay);
    };

    const hideTooltip = () => {
      clearTimeout(timeoutRef.current);
      tooltip.hidePopover?.();
      clearTriggerTextStyles(tooltip);
    };

    // New content while open: keep the trigger's font and re-center on the new size.
    if (isPopoverOpen(tooltip)) {
      applyTriggerTextStyles(
        tooltip,
        getTextStyleSource(trigger),
        TOOLTIP_TEXT_STYLE_PROPS
      );
      positionTooltip();
    }

    trigger.addEventListener('mouseenter', showTooltip);
    trigger.addEventListener('mouseleave', hideTooltip);
    trigger.addEventListener('focusin', showTooltip);
    trigger.addEventListener('focusout', hideTooltip);

    return () => {
      clearTimeout(timeoutRef.current);
      if (!isPopoverOpen(tooltip)) clearTriggerTextStyles(tooltip);
      trigger.removeEventListener('mouseenter', showTooltip);
      trigger.removeEventListener('mouseleave', hideTooltip);
      trigger.removeEventListener('focusin', showTooltip);
      trigger.removeEventListener('focusout', hideTooltip);
    };
  }, [content, delay, direction, tooltipRef, triggerRef]);
};

export const TooltipSimple = (
  props: Omit<TooltipProps, 'disabled' | 'overTrigger'>
) => <TooltipCore usePositionSetup={useSimplePositionSetup} {...props} />;
