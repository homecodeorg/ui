import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import { findTextLinks, isBareFileName } from './findTextLinks';
import { createLinkHighlightExtension } from './createLinkHighlightExtension';
import { NonInclusiveLink } from './nonInclusiveLink';

const values = (text: string) => findTextLinks(text).map(l => l.value);

describe('findTextLinks', () => {
  it('skips a file name at the end of a path', () => {
    expect(values('see docs/marketing/advertising-channels.md now')).toEqual(
      []
    );
    expect(values('C:\\work\\notes.md')).toEqual([]);
  });

  it('skips bare file names whose extension is a TLD', () => {
    expect(values('open README.md and run install.sh')).toEqual([]);
    expect(values('main.rs, app.py')).toEqual([]);
  });

  it('still links domains, www and full URLs', () => {
    expect(values('go to example.com or www.notes.md')).toEqual([
      'example.com',
      'www.notes.md',
    ]);
    expect(
      values(
        'https://github.com/a/b/blob/main/docs/readme.md and https://bun.sh'
      )
    ).toEqual([
      'https://github.com/a/b/blob/main/docs/readme.md',
      'https://bun.sh',
    ]);
  });

  it('tells file names from hosts', () => {
    expect(isBareFileName('notes.md')).toBe(true);
    expect(isBareFileName('example.com/a.md')).toBe(false);
    expect(isBareFileName('http://notes.md')).toBe(false);
  });
});

describe('NonInclusiveLink', () => {
  const linkTexts = (editor: Editor) => {
    const texts: string[] = [];
    editor.state.doc.descendants(node => {
      if (node.isText && node.marks.some(m => m.type.name === 'link'))
        texts.push(node.text!);
    });
    return texts;
  };

  let editor: Editor;
  beforeEach(() => {
    editor = new Editor({
      extensions: [StarterKit.configure({ link: false }), NonInclusiveLink],
    });
  });
  afterEach(() => editor.destroy());

  it('does not autolink a typed file name', () => {
    editor.commands.insertContent('notes.md');
    editor.view.dispatch(editor.state.tr.insertText(' '));
    expect(linkTexts(editor)).toEqual([]);
  });

  it('still autolinks a typed domain', () => {
    editor.commands.insertContent('example.com');
    editor.view.dispatch(editor.state.tr.insertText(' '));
    expect(linkTexts(editor)).toEqual(['example.com']);
  });

  it('does not link a pasted path', () => {
    // jsdom has no ClipboardEvent; pasteText only needs the constructor.
    (globalThis as any).ClipboardEvent ??= class extends Event {};
    editor.view.pasteText(
      'docs/marketing/advertising-channels.md https://example.com'
    );
    expect(linkTexts(editor)).toEqual(['https://example.com']);
  });
});

describe('link highlight', () => {
  it('colors domains but not file paths', () => {
    const editor = new Editor({
      extensions: [
        StarterKit.configure({ link: false }),
        createLinkHighlightExtension('hl'),
      ],
      content: '<p>docs/marketing/advertising-channels.md on example.com</p>',
    });
    const marked = Array.from(
      editor.view.dom.querySelectorAll('.hl'),
      el => el.textContent
    );
    expect(marked).toEqual(['example.com']);
    editor.destroy();
  });
});
