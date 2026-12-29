// Half the tail base plus the corner radius: the tail never sits on a rounded corner.
const TAIL_EDGE_GAP = 10;

function clampTail(offset: number, size: number) {
  if (size <= TAIL_EDGE_GAP * 2) return size / 2;
  return Math.max(TAIL_EDGE_GAP, Math.min(offset, size - TAIL_EDGE_GAP));
}

/**
 * Aims the tail at the trigger's center, even when the viewport clamp shifted
 * the tooltip. `left`/`top` are the tooltip's final viewport position.
 */
export function setTailPosition(
  tooltip: HTMLElement,
  triggerRect: DOMRect,
  tooltipRect: DOMRect,
  left: number,
  top: number
) {
  const x = triggerRect.left + triggerRect.width / 2 - left;
  const y = triggerRect.top + triggerRect.height / 2 - top;

  tooltip.style.setProperty(
    '--tooltip-tail-x',
    `${clampTail(x, tooltipRect.width)}px`
  );
  tooltip.style.setProperty(
    '--tooltip-tail-y',
    `${clampTail(y, tooltipRect.height)}px`
  );
}
