export type PromptComposerEnterAction = 'submit' | 'pass';

export type PromptComposerEnterInput = {
  shiftKey: boolean;
  /** Cmd (macOS) or Ctrl pressed with Enter. */
  modKey: boolean;
  allowEnterSubmit: boolean;
  suggestionOpen: boolean;
  /** Text already has a line break, or the caret is in a list/quote block. */
  multiline: boolean;
};

/**
 * What Enter does in the prompt composer.
 * - Cmd/Ctrl+Enter always submits (it must never insert a line break).
 * - Shift+Enter always inserts a line break.
 * - Plain Enter submits a single-line prompt when `allowEnterSubmit` is set and
 *   no suggestion menu is open; otherwise it inserts a line break.
 */
export function promptComposerEnterAction({
  shiftKey,
  modKey,
  allowEnterSubmit,
  suggestionOpen,
  multiline,
}: PromptComposerEnterInput): PromptComposerEnterAction {
  if (shiftKey) return 'pass';
  if (modKey) return 'submit';
  if (!allowEnterSubmit || suggestionOpen || multiline) return 'pass';
  return 'submit';
}
