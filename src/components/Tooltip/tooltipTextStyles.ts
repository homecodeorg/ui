export const TRIGGER_TEXT_STYLE_PROPS = [
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'font-stretch',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'text-transform',
  'text-indent',
  'text-decoration-line',
  'text-decoration-color',
  'text-decoration-style',
  'text-decoration-thickness',
  'text-underline-offset',
  'font-feature-settings',
  'font-variation-settings',
  'font-kerning',
  'font-optical-sizing',
  'font-synthesis',
  'font-variant-numeric',
  'font-variant-ligatures',
  'font-variant-caps',
  'font-variant-east-asian',
  'tab-size',
  'color',
  'word-break',
  'overflow-wrap',
  'hyphens',
] as const;

function hasDirectText(el: HTMLElement) {
  return Array.from(el.childNodes).some(
    node =>
      node.nodeType === Node.TEXT_NODE &&
      (node.textContent?.trim().length ?? 0) > 0
  );
}

export function getTextStyleSource(triggerEl: HTMLElement): HTMLElement {
  let source = triggerEl;

  const walk = (el: HTMLElement) => {
    if (hasDirectText(el)) {
      source = el;
    }

    for (const child of el.children) {
      if (child instanceof HTMLElement) {
        walk(child);
      }
    }
  };

  walk(triggerEl);
  return source;
}

// A plain tooltip sits on its own background, so it keeps its own color and
// decoration: a primary Button's dark label or a link's underline made it
// unreadable. Only the over-trigger tooltip, drawn exactly over the trigger's
// text, copies everything.
const OWN_LOOK_PROPS = new Set<string>([
  'color',
  'text-decoration-line',
  'text-decoration-color',
  'text-decoration-style',
  'text-decoration-thickness',
  'text-underline-offset',
]);

export const TOOLTIP_TEXT_STYLE_PROPS = TRIGGER_TEXT_STYLE_PROPS.filter(
  prop => !OWN_LOOK_PROPS.has(prop)
);

export function applyTriggerTextStyles(
  contentEl: HTMLElement,
  sourceEl: HTMLElement,
  props: readonly string[] = TRIGGER_TEXT_STYLE_PROPS
) {
  const computed = window.getComputedStyle(sourceEl);

  for (const prop of props) {
    contentEl.style.setProperty(prop, computed.getPropertyValue(prop));
  }
}

export function clearTriggerTextStyles(contentEl: HTMLElement) {
  for (const prop of TRIGGER_TEXT_STYLE_PROPS) {
    contentEl.style.removeProperty(prop);
  }
}
