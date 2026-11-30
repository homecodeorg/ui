import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import {
  createInlineCodeHighlightExtension,
  findInlineCodeSpans,
} from './createInlineCodeHighlightExtension';

const spans = (text: string) =>
  findInlineCodeSpans(text).map(({ start, end }) => text.slice(start, end));

describe('findInlineCodeSpans', () => {
  it('finds single-backtick spans', () => {
    expect(spans('what is the number `42`')).toEqual(['`42`']);
    expect(spans('`a` and `b c`')).toEqual(['`a`', '`b c`']);
  });

  it('ignores unclosed, empty and multi-backtick runs', () => {
    expect(spans('what is `42')).toEqual([]);
    expect(spans('empty `` here')).toEqual([]);
    expect(spans('```js code```')).toEqual([]);
    expect(spans('``double``')).toEqual([]);
  });

  it('never crosses a line break or a chip', () => {
    expect(spans('`a\nb`')).toEqual([]);
    expect(spans('`a￼b`')).toEqual([]);
  });
});

describe('inline code in the editor', () => {
  let editor: Editor;

  beforeEach(() => {
    editor = new Editor({
      extensions: [
        StarterKit.configure({ code: false }),
        createInlineCodeHighlightExtension({ code: 'code', tick: 'tick' }),
      ],
      content: '<p>what is the number `42</p>',
    });
  });

  afterEach(() => editor.destroy());

  it('formats the span once the closing backtick is typed and keeps it in the text', () => {
    const { view } = editor;
    expect(view.dom.querySelector('.code')).toBeNull();
    const end = view.state.doc.content.size - 1;
    view.dispatch(view.state.tr.insertText('`', end));
    expect(editor.getText()).toBe('what is the number `42`');
    expect(view.dom.querySelector('.code')?.textContent).toBe('42');
    expect(view.dom.querySelectorAll('.tick')).toHaveLength(2);
  });
});
