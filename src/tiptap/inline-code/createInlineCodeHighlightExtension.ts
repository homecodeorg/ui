import { Extension } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/** One char per leaf node (mention chip, hard break), so offsets map to positions. */
const LEAF = '￼';

export type InlineCodeSpan = {
  /** Offset of the opening backtick. */
  start: number;
  /** Offset just past the closing backtick. */
  end: number;
};

/**
 * `code` spans in one line of text: a single backtick, at least one char that
 * is not a backtick, then a single backtick. Runs of 2+ backticks (```fences,
 * ``double``) are left alone, and a span never crosses a chip or line break.
 */
export function findInlineCodeSpans(text: string): InlineCodeSpan[] {
  const spans: InlineCodeSpan[] = [];
  let open = -1;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === LEAF || ch === '\n') {
      open = -1;
      i++;
      continue;
    }
    if (ch !== '`') {
      i++;
      continue;
    }
    let run = 1;
    while (text[i + run] === '`') run++;
    if (run > 1) {
      open = -1;
    } else if (open >= 0 && i > open + 1) {
      spans.push({ start: open, end: i + 1 });
      open = -1;
    } else {
      open = i;
    }
    i += run;
  }
  return spans;
}

export type InlineCodeHighlightClassNames = {
  /** The code between the backticks. */
  code: string;
  /** Each backtick. */
  tick?: string;
};

function buildDecorations(
  doc: PMNode,
  classNames: InlineCodeHighlightClassNames
): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textBetween(0, node.content.size, undefined, LEAF);
    const base = pos + 1;
    for (const { start, end } of findInlineCodeSpans(text)) {
      decorations.push(
        Decoration.inline(base + start + 1, base + end - 1, {
          class: classNames.code,
        })
      );
      if (classNames.tick) {
        for (const at of [start, end - 1]) {
          decorations.push(
            Decoration.inline(base + at, base + at + 1, {
              class: classNames.tick,
            })
          );
        }
      }
    }
    return false;
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Shows `code` spans in plain text as inline code. The backticks stay in the
 * text, so getText() keeps the markdown (StarterKit's `code` mark would drop
 * them): use it with StarterKit `code: false`.
 */
export function createInlineCodeHighlightExtension(
  classNames: InlineCodeHighlightClassNames
) {
  const key = new PluginKey<DecorationSet>('inlineCodeHighlight');

  return Extension.create({
    name: 'inlineCodeHighlight',
    addProseMirrorPlugins() {
      return [
        new Plugin<DecorationSet>({
          key,
          state: {
            init: (_, { doc }) => buildDecorations(doc, classNames),
            apply: (tr, prev) =>
              tr.docChanged ? buildDecorations(tr.doc, classNames) : prev,
          },
          props: {
            decorations: state => key.getState(state),
          },
        }),
      ];
    },
  });
}
