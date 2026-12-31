import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { FormattedText } from './FormattedText';
import type { Injector } from './FormattedText.types';
import S from './FormattedText.styl';

jest.mock('uilib/components/Router/Link/Link', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href?: string }) => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('uilib/components/Tooltip/Tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const COMBINED = `
# Heading 1
## Heading 2
**Bold**, *italic*, and inline \`code\`.
---
\`\`\`
const hello = "world";
\`\`\`
---
- Bullet one
- Bullet two
---
1. First
2. Second
---
Markdown link: [uilib](https://uilib.apostol.space)
Bare URL: https://example.com
Result: {"ok":true,"count":3}
| Name | Size |
| --- | --- |
| **Alpha** | \`s\` |
| Beta | m |

---

Continue? [choice:yes|Yes] [choice:no|No]
`;

describe('FormattedText', () => {
  test('renders choice tokens as buttons in combined markdown', () => {
    render(<FormattedText text={COMBINED} />);

    expect(screen.getByRole('button', { name: 'Yes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No' })).toBeInTheDocument();
    expect(screen.queryByText(/\[choice:yes\|Yes\]/)).not.toBeInTheDocument();
  });

  test('calls onButtonClick with token payload', async () => {
    const onButtonClick = jest.fn();
    render(<FormattedText text={COMBINED} onButtonClick={onButtonClick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(onButtonClick).toHaveBeenCalledWith({
      text: 'Yes',
      choice: 'yes',
    });
  });

  test('renders --- after a table as a horizontal rule, not literal text', () => {
    const text = `| Name | Size |
| --- | --- |
| **Alpha** | \`s\` |
| Beta | m |

---

Continue? [choice:yes|Yes] [choice:no|No]
`;
    const { container } = render(<FormattedText text={text} />);

    expect(container.textContent).not.toMatch(/---/);
    expect(container.querySelector(`.${S.line}`)).toBeInTheDocument();
    expect(screen.getByText(/Continue\?/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No' })).toBeInTheDocument();
  });

  test('renders thematic break after table in combined example markdown', () => {
    const { container } = render(<FormattedText text={COMBINED} />);

    expect(container.textContent).not.toMatch(/---\s*Continue/);
    expect(container.querySelectorAll(`.${S.line}`).length).toBeGreaterThan(0);
    expect(screen.getByText(/Continue\?/)).toBeInTheDocument();
  });

  test('blank lines become line breaks, not one collapsed text node', () => {
    const { container } = render(
      <FormattedText text={'First paragraph.\n\nSecond paragraph.'} />
    );
    const root = container.firstElementChild as HTMLElement;
    const textNodes = Array.from(root.children)
      .filter(n => n.tagName === 'SPAN')
      .map(n => n.textContent);

    expect(root.querySelectorAll('br').length).toBeGreaterThanOrEqual(2);
    expect(
      textNodes.some(t => t?.includes('First') && t.includes('Second'))
    ).toBe(false);
  });

  test('wraps text runs in spans, so no bare text sits beside a block', () => {
    // WebKit paints no ::highlight() on text in an anonymous block box.
    const { container } = render(
      <FormattedText
        text={'Intro line\n## Heading\n- **Bold:** plain text\nOutro'}
      />
    );
    const root = container.firstElementChild as HTMLElement;
    const bareText = Array.from(root.childNodes).filter(
      n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim()
    );

    expect(bareText).toHaveLength(0);
    expect(root.querySelector('h2')).toHaveTextContent('Heading');
    expect(root.textContent).toContain('Intro line');
    expect(root.textContent).toContain('plain text');
  });

  test('app http URLs become //app paths (router root), not current-route relative', () => {
    render(
      <FormattedText text="See [OFAC](http://localhost:3040/app/investigate/doc/opensanctions%3Aofac-pr-a45ec49b63a696b5af204fc59bdbd9d058d4ba2f)" />
    );

    expect(screen.getByRole('link', { name: 'OFAC' })).toHaveAttribute(
      'href',
      '//app/investigate/doc/opensanctions%3Aofac-pr-a45ec49b63a696b5af204fc59bdbd9d058d4ba2f'
    );
  });

  test('file names and paths are not links, domains still are', () => {
    render(
      <FormattedText text="Edit scripts/deploy.sh and docs/marketing/channels.md, run setup.sh, see example.com" />
    );

    const links = screen.getAllByRole('link');
    expect(links.map(l => l.textContent)).toEqual(['example.com']);
  });

  test('renderLink renders markdown links and bare URLs', () => {
    const seen: { href: string; text: string }[] = [];
    render(
      <FormattedText
        text="Read [the post](www.example.com/post) or https://example.org/a"
        renderLink={link => {
          seen.push(link);
          return (
            <a data-testid="custom" href={link.href}>
              {link.text}
            </a>
          );
        }}
      />
    );

    expect(screen.getAllByTestId('custom')).toHaveLength(2);
    expect(seen).toEqual([
      { href: 'https://www.example.com/post', text: 'the post' },
      { href: 'https://example.org/a', text: 'https://example.org/a' },
    ]);
  });

  test('bold around a link stays bold and out of the URL', () => {
    const { container } = render(
      <FormattedText text="Write to **contact@aipornranking.com**. Opened **https://aipornranking.com/llms.txt** and see x.com." />
    );

    const links = screen.getAllByRole('link');
    expect(links.map(l => l.textContent)).toEqual([
      'https://aipornranking.com/llms.txt',
      'x.com',
    ]);
    expect(links[0]).toHaveAttribute(
      'href',
      'https://aipornranking.com/llms.txt'
    );
    expect(container.textContent).not.toContain('**');
    const strongs = [...container.querySelectorAll('strong')];
    expect(strongs.map(s => s.textContent)).toEqual([
      'contact@aipornranking.com',
      'https://aipornranking.com/llms.txt',
    ]);
  });

  test('a URL keeps its own closing parenthesis, not the sentence one', () => {
    render(
      <FormattedText text="(see https://en.wikipedia.org/wiki/Foo_(bar))" />
    );

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://en.wikipedia.org/wiki/Foo_(bar)'
    );
  });

  test('a bold markdown link label stays one link', () => {
    render(<FormattedText text="Go [**here**](https://example.com/a) now" />);

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://example.com/a'
    );
  });

  test('external http URLs stay absolute', () => {
    render(
      <FormattedText text="See [OS](https://www.opensanctions.org/entities/ofac-pr)" />
    );

    expect(screen.getByRole('link', { name: 'OS' })).toHaveAttribute(
      'href',
      'https://www.opensanctions.org/entities/ofac-pr'
    );
  });

  test('consecutive lines after HR and around links do not collapse', () => {
    const text = `2. Second
---
Markdown link: [uilib](https://uilib.apostol.space)

Bare URL: https://example.com

Result: {"ok":true,"count":3}
`;
    const { container } = render(<FormattedText text={text} />);
    const root = container.firstElementChild as HTMLElement;
    const textNodes = Array.from(root.children)
      .filter(n => n.tagName === 'SPAN')
      .map(n => n.textContent ?? '');

    expect(container.querySelector(`.${S.line}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'uilib' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'https://example.com' })
    ).toBeInTheDocument();
    expect(container.querySelector('pre')).toHaveTextContent(/"ok": true/);
    expect(root.querySelectorAll('br').length).toBeGreaterThan(0);
    expect(
      textNodes.some(t => t.includes('Markdown link') && t.includes('Bare URL'))
    ).toBe(false);
    expect(
      textNodes.some(t => t.includes('Bare URL') && t.includes('Result'))
    ).toBe(false);
  });
  describe('quotes', () => {
    const quotesOf = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('[data-quote]')).map(
        el => el.textContent
      );

    test('shows a `> ` line as a quote when asked to', () => {
      const { container } = render(
        <FormattedText quotes text={'> a passage\n\nwhat is this?'} />
      );

      expect(quotesOf(container)).toEqual(['a passage']);
      expect(container.querySelector(`.${S.quote}`)).toBeInTheDocument();
      expect(container.textContent).toContain('what is this?');
      expect(container.textContent).not.toContain('>');
    });

    test('shows each quote of a message separately', () => {
      const { container } = render(
        <FormattedText quotes text={'> one\n\n> two\n\nask'} />
      );

      expect(quotesOf(container)).toEqual(['one', 'two']);
    });

    test('keeps the lines of one quote together, blank ones too', () => {
      const { container } = render(
        <FormattedText quotes text={'> one\n> two\n>\n> three\nask'} />
      );

      expect(quotesOf(container)).toEqual(['one\ntwo\n\nthree']);
    });

    test('shows a quote after other text', () => {
      const { container } = render(
        <FormattedText quotes text={'see this\n> a passage\nwhy?'} />
      );

      expect(quotesOf(container)).toEqual(['a passage']);
      expect(container.textContent).toContain('see this');
      expect(container.textContent).toContain('why?');
    });

    test('shows no blank line between a quote and the text after it', () => {
      const { container } = render(
        <FormattedText quotes text={'> a passage\n\n \n\nwhat is this?'} />
      );
      const quote = container.querySelector('[data-quote]')!;

      expect(quote.nextSibling?.textContent).toBe('what is this?');
      expect(container.querySelectorAll('br')).toHaveLength(0);
    });

    test('drops a Windows blank line after a quote too', () => {
      const { container } = render(
        <FormattedText quotes text={'> a passage\r\n\r\nwhat is this?'} />
      );

      expect(container.querySelectorAll('br')).toHaveLength(0);
    });

    test('keeps the indent of the line after a quote', () => {
      const { container } = render(
        <FormattedText quotes breaks={false} text={'> a\n\n  b'} />
      );

      expect(
        container.querySelector('[data-quote]')!.nextSibling?.textContent
      ).toBe('  b');
    });

    test('formats the text around a quote as usual', () => {
      render(<FormattedText quotes text={'> a passage\n\n**why** so?'} />);

      expect(screen.getByText('why').tagName).toBe('STRONG');
    });

    test('leaves a `>` inside a code block alone', () => {
      const { container } = render(
        <FormattedText quotes text={'```\n> not a quote\n```'} />
      );

      expect(quotesOf(container)).toEqual([]);
      expect(container.textContent).toContain('> not a quote');
    });

    test('leaves `>` text alone when not asked', () => {
      const { container } = render(<FormattedText text={'> a passage'} />);

      expect(quotesOf(container)).toEqual([]);
      expect(container.textContent).toContain('> a passage');
    });
  });

  describe('injectors', () => {
    const shout: Injector = content => {
      const matches = content.match(/#(\w+)/);
      if (!matches) return null;
      return {
        elem: <mark>{matches[1].toUpperCase()}</mark>,
        index: matches.index!,
        length: matches[0].length,
      };
    };

    test('renders what an extra injector finds', () => {
      render(
        <FormattedText injectors={[shout]} text="hello #world and #you" />
      );

      expect(screen.getByText('WORLD').tagName).toBe('MARK');
      expect(screen.getByText('YOU').tagName).toBe('MARK');
    });

    test('tries extra injectors before the built-in ones', () => {
      const asPlain: Injector = content => {
        const matches = content.match(/\*\*raw\*\*/);
        if (!matches) return null;
        return {
          elem: <span>{matches[0]}</span>,
          index: matches.index!,
          length: matches[0].length,
        };
      };
      const { container } = render(
        <FormattedText injectors={[asPlain]} text="**raw** and **bold**" />
      );

      expect(container.querySelector('strong')).toHaveTextContent('bold');
      expect(screen.getByText('**raw**').tagName).toBe('SPAN');
    });

    test('leaves the inside of a code block to the code block', () => {
      const { container } = render(
        <FormattedText injectors={[shout]} text={'```\n#tag\n```\n#real'} />
      );

      expect(container.querySelector('code')).toHaveTextContent('#tag');
      expect(screen.getAllByText('REAL')).toHaveLength(1);
      expect(screen.queryByText('TAG')).not.toBeInTheDocument();
    });

    test('runs before the JSON built-in', () => {
      const asJson: Injector = content => {
        const index = content.indexOf('{"a":1}');
        if (index < 0) return null;
        return {
          elem: <em data-testid="own-json">a is 1</em>,
          index,
          length: 7,
        };
      };
      const { container } = render(
        <FormattedText injectors={[asJson]} text={'see {"a":1} here'} />
      );

      expect(screen.getByTestId('own-json')).toBeInTheDocument();
      expect(container.querySelector('pre')).not.toBeInTheDocument();
    });

    test('also runs on the cells of a table', () => {
      render(
        <FormattedText
          injectors={[shout]}
          text={'| Name |\n| --- |\n| #alpha |\n'}
        />
      );

      expect(screen.getByText('ALPHA').tagName).toBe('MARK');
    });

    test('built-ins still work next to extra injectors', () => {
      render(<FormattedText injectors={[shout]} text="#tag and *italic*" />);

      expect(screen.getByText('TAG')).toBeInTheDocument();
      expect(screen.getByText('italic').tagName).toBe('EM');
    });
  });
  describe('breaks', () => {
    test('keeps newlines as text when turned off', () => {
      const { container } = render(
        <FormattedText breaks={false} text={'one\ntwo\n\nthree'} />
      );

      expect(container.querySelector('br')).not.toBeInTheDocument();
      expect(container.textContent).toBe('one\ntwo\n\nthree');
    });

    test('turns newlines into <br> by default', () => {
      const { container } = render(<FormattedText text={'one\ntwo'} />);

      expect(container.querySelectorAll('br')).toHaveLength(1);
    });

    test('a table swallows the blank lines after it when newlines stay text', () => {
      const { container } = render(
        <FormattedText
          breaks={false}
          text={'| A |\n| --- |\n| 1 |\n\n\nAfter'}
        />
      );

      expect(container.querySelector('table')).toBeInTheDocument();
      expect(container.firstElementChild?.lastChild?.textContent).toBe('After');
    });

    test('a table keeps the blank lines after it as breaks by default', () => {
      const { container } = render(
        <FormattedText text={'| A |\n| --- |\n| 1 |\n\nAfter'} />
      );

      expect(container.querySelectorAll('br')).toHaveLength(1);
    });

    test('a heading swallows the blank lines around it when newlines stay text', () => {
      const { container } = render(
        <FormattedText breaks={false} text={'before\n\n## Title\n\nafter'} />
      );

      expect(container.querySelector('h2')).toHaveTextContent('Title');
      expect(container.textContent).toBe('beforeTitleafter');
    });

    test('a heading with inline code in it is still a heading', () => {
      const { container } = render(
        <FormattedText
          text={
            'Intro `a.io` text.\n\n### `b.io` ("Submit" form)\nThe form on `b.io` was not sent.'
          }
        />
      );

      const h3 = container.querySelector('h3');
      expect(h3).toBeInTheDocument();
      expect(h3).toHaveTextContent('b.io ("Submit" form)');
      expect(h3?.querySelector('code')).toHaveTextContent('b.io');
      expect(container.textContent).not.toContain('###');
      expect(container.querySelectorAll('code')).toHaveLength(3);
    });

    test('a heading in a table cell with inline code is still a heading', () => {
      const { container } = render(
        <FormattedText text={'| A |\n| --- |\n| ## `x` y |'} />
      );

      expect(container.querySelector('td h2')).toHaveTextContent('x y');
    });

    test('a ### line inside a code block stays code', () => {
      const { container } = render(
        <FormattedText text={'```\n### not a heading\n```'} />
      );

      expect(container.querySelector('h3')).not.toBeInTheDocument();
      expect(container.querySelector('pre, code')).toHaveTextContent(
        '### not a heading'
      );
    });
  });

  describe('code block copy button', () => {
    test('copies the code and shows it was copied', async () => {
      const writeText = jest.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText } });
      render(<FormattedText text={'```js\nconst a = 1;\n```'} />);

      await userEvent.click(screen.getByRole('button', { name: 'Copy code' }));

      expect(writeText).toHaveBeenCalledWith('const a = 1;');
      expect(
        await screen.findByRole('button', { name: 'Copied' })
      ).toBeInTheDocument();
    });

    test('inline code gets no button', () => {
      render(<FormattedText text="run `yarn`" />);

      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });
  describe('multi-click selection', () => {
    // jsdom has no layout: point the caret at an offset in the block's text.
    const caretAt = (block: Element, offset: number) => {
      (document as any).caretRangeFromPoint = () => {
        const range = document.createRange();
        range.setStart(block.firstChild!, offset);
        return range;
      };
    };
    afterEach(() => {
      delete (document as any).caretRangeFromPoint;
    });

    test('a triple click selects the clicked line of a code block', () => {
      const { container } = render(
        <FormattedText text={'before\n```\nline 1\nline 2\n```\nafter'} />
      );
      const code = container.querySelector(`.${S.codeBlock}`)!;
      caretAt(code, 9);

      fireEvent.mouseDown(code, { detail: 3 });

      expect(window.getSelection()!.toString()).toBe('line 2');
    });

    test('a fourth click selects the whole code block', () => {
      const { container } = render(
        <FormattedText text={'before\n```\nline 1\nline 2\n```\nafter'} />
      );
      const code = container.querySelector(`.${S.codeBlock}`)!;
      caretAt(code, 2);

      fireEvent.mouseDown(code, { detail: 4 });

      expect(window.getSelection()!.toString()).toBe('line 1\nline 2');
    });

    test('JSON blocks select a line, then the whole block', () => {
      const { container } = render(
        <FormattedText text={'Result: {"ok":true} done'} />
      );
      const pre = container.querySelector(`.${S.jsonPre}`)!;
      caretAt(pre, 4);

      fireEvent.mouseDown(pre, { detail: 3 });
      expect(window.getSelection()!.toString()).toBe('  "ok": true');

      fireEvent.mouseDown(pre, { detail: 4 });
      expect(window.getSelection()!.toString()).toBe('{\n  "ok": true\n}');
    });

    test('a double click is left to the browser', () => {
      window.getSelection()!.removeAllRanges();
      const { container } = render(
        <FormattedText text={'```\nconst a = 1;\n```'} />
      );

      fireEvent.mouseDown(container.querySelector(`.${S.codeBlock}`)!, {
        detail: 2,
      });

      expect(window.getSelection()!.toString()).toBe('');
    });
  });

  describe('text before a block at the end', () => {
    // An agent reply ending in a ``` block lost all inline code before it.
    test('inline code before a closing code block still renders', () => {
      const { container } = render(
        <FormattedText
          breaks={false}
          text={
            'Saved in `Documents` for `admin@x.ai`.\n\n```md\n# Title\nSource: `list.com`\n```'
          }
        />
      );

      const codes = [...container.querySelectorAll(`code.${S.codeInline}`)];
      expect(codes.map(c => c.textContent)).toEqual([
        'Documents',
        'admin@x.ai',
      ]);
      expect(container.querySelector(`code.${S.codeBlock}`)).toHaveTextContent(
        'Source: `list.com`'
      );
      expect(container.textContent).not.toContain('`Documents`');
    });

    test('a bare link before a markdown link at the end renders', () => {
      const { container } = render(
        <FormattedText text="see a.com and [docs](https://b.com)" />
      );

      expect(
        [...container.querySelectorAll('a')].map(a => a.textContent)
      ).toEqual(['a.com', 'docs']);
    });
  });

  describe('domain in inline code', () => {
    test('is code, not a link', () => {
      const { container } = render(
        <FormattedText text="dropped `aipornranking.com` earlier" />
      );

      expect(container.querySelector('a')).toBeNull();
      expect(container.querySelector(`code.${S.codeInline}`)).toHaveTextContent(
        'aipornranking.com'
      );
    });

    test('a link never takes a backtick', () => {
      const { container } = render(<FormattedText text="see x.com` here" />);

      expect(container.querySelector('a')).toHaveTextContent(/^x\.com$/);
      expect(container.querySelector('a')).toHaveAttribute(
        'href',
        expect.not.stringContaining('`')
      );
    });
  });
});
