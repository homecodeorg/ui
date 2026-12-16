import type { Editor } from '@tiptap/core';
import {
  Fragment,
  type Node as PMNode,
  type ResolvedPos,
  type Schema,
  Slice,
} from '@tiptap/pm/model';

/**
 * Plain lines of the prompt stay in one paragraph, split by hard breaks.
 * getText() joins blocks with a blank line, so a paragraph per line would
 * send `a\n\nb` for two lines that the composer shows with no gap.
 */

/** A paragraph of `lines` joined by hard breaks, `null` without them. */
function linesParagraph(schema: Schema, lines: Fragment[]): PMNode | null {
  const { paragraph, hardBreak } = schema.nodes;
  if (!paragraph || !hardBreak) return null;
  const parts: PMNode[] = [];
  lines.forEach((line, i) => {
    if (i > 0) parts.push(hardBreak.create());
    line.forEach(node => parts.push(node));
  });
  return paragraph.create(null, parts);
}

/** Pasted plain text: every line kept, blank ones too, in one paragraph. */
export function promptLinesTextParser(
  text: string,
  $context: ResolvedPos
): Slice | null {
  if ($context.parent.type.spec.code) return null;
  const { schema } = $context.doc.type;
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => (line ? Fragment.from(schema.text(line)) : Fragment.empty));
  const para = linesParagraph(schema, lines);
  return para ? new Slice(Fragment.from(para), 1, 1) : null;
}

/**
 * A pasted run of paragraphs (HTML lines, our own copied lines) becomes one
 * paragraph with hard breaks, so it is sent as it looks. Lists and quotes
 * keep their own blocks.
 */
export function promptLinesTransformPasted(
  slice: Slice,
  schema: Schema
): Slice {
  const nodes: PMNode[] = [];
  let run: PMNode[] = [];
  let changed = false;
  const flush = () => {
    if (run.length > 1) {
      const para = linesParagraph(
        schema,
        run.map(p => p.content)
      );
      if (para) {
        nodes.push(para);
        changed = true;
      } else nodes.push(...run);
    } else nodes.push(...run);
    run = [];
  };
  slice.content.forEach(node => {
    if (node.type.name === 'paragraph') run.push(node);
    else {
      flush();
      nodes.push(node);
    }
  });
  flush();
  if (!changed) return slice;
  return new Slice(Fragment.from(nodes), slice.openStart, slice.openEnd);
}

/**
 * Enter in a plain line adds a line break in the same paragraph, as
 * Shift+Enter does. In a list or a quote being typed it is left to them.
 */
export function promptLinesEnter(
  editor: Editor,
  inBlock: ($pos: ResolvedPos) => boolean
): boolean {
  const { $from } = editor.state.selection;
  if ($from.parent.type.name !== 'paragraph' || inBlock($from)) return false;
  return editor.commands.setHardBreak();
}
