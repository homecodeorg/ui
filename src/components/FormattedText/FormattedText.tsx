import React, { useEffect, useRef, useState } from 'react';

import { Button } from 'uilib/components/Button/Button';
import { Icon } from 'uilib/components/Icon/Icon';
import { Link } from 'uilib/components/Router/Link/Link';
import { Table } from 'uilib/components/Table/Table';
import { Tooltip } from 'uilib/components/Tooltip/Tooltip';
import { isTextLink } from 'uilib/tiptap/link-highlight/findTextLinks';

import S from './FormattedText.styl';
import type {
  FormattedTextProps,
  InjectionResult,
  Injector,
} from './FormattedText.types';

function isAppOriginHost(hostname: string) {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  if (typeof location === 'undefined') return false;
  return hostname === location.hostname;
}

export function hrefForFormattedLink(url: string): string {
  const value = url.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      if (
        parsed.pathname.startsWith('/app/') &&
        isAppOriginHost(parsed.hostname)
      ) {
        return `/${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    } catch {
      return value;
    }
    return value;
  }
  if (value.startsWith('//app/')) return value;
  if (value.startsWith('/app/')) return `/${value}`;
  if (value.startsWith('app/')) return `//${value}`;
  return value;
}

export function findJsonEndExclusive(content: string, start: number): number {
  const first = content[start];
  if (first !== '{' && first !== '[') return -1;
  const stack: string[] = first === '{' ? ['}'] : [']'];
  let i = start + 1;
  let inString = false;
  let escape = false;
  while (i < content.length && stack.length > 0) {
    const c = content[i];
    if (inString) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') inString = false;
      i++;
      continue;
    }
    if (c === '"') {
      inString = true;
      i++;
      continue;
    }
    if (c === '{') {
      stack.push('}');
      i++;
      continue;
    }
    if (c === '[') {
      stack.push(']');
      i++;
      continue;
    }
    if (c === '}' || c === ']') {
      if (c !== stack[stack.length - 1]) return -1;
      stack.pop();
      i++;
      continue;
    }
    i++;
  }
  return stack.length > 0 ? -1 : i;
}

/**
 * A bare URL found in text often runs into the markdown or punctuation right
 * after it: `**https://x.com**`, `see x.com.`, `(x.com)`, a stray backtick.
 * Those characters end the sentence, not the URL. A `)` or `]` stays when the URL opened one
 * itself (`wiki/Foo_(bar)`).
 */
export function trimLinkTail(value: string): string {
  let end = value.length;
  while (end > 0) {
    const c = value[end - 1];
    if ('*_~.,;:!?\'"`'.includes(c)) {
      end -= 1;
      continue;
    }
    if (c === ')' || c === ']') {
      const open = c === ')' ? '(' : '[';
      const head = value.slice(0, end);
      const opens = head.split(open).length - 1;
      const closes = head.split(c).length - 1;
      if (closes > opens) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return value.slice(0, end);
}

const COPIED_MS = 1500;

function selectRange(range: Range) {
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Text node and offset under the pointer, or null where the browser can't tell. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (
      x: number,
      y: number
    ) => { offsetNode: Node; offset: number } | null;
  };
  if (doc.caretPositionFromPoint) {
    const pos = doc.caretPositionFromPoint(x, y);
    return pos ? { node: pos.offsetNode, offset: pos.offset } : null;
  }
  const range = doc.caretRangeFromPoint?.(x, y);
  return range
    ? { node: range.startContainer, offset: range.startOffset }
    : null;
}

/**
 * The block's line under the pointer, without its newline, or the whole block
 * where the pointer is not over its text.
 */
function lineRangeAt(block: HTMLElement, x: number, y: number): Range {
  const range = document.createRange();
  range.selectNodeContents(block);
  const caret = caretAt(x, y);
  const text = caret?.node;
  if (!text || text.nodeType !== Node.TEXT_NODE || !block.contains(text))
    return range;
  const value = text.textContent ?? '';
  const start = value.lastIndexOf('\n', caret.offset - 1) + 1;
  const newline = value.indexOf('\n', caret.offset);
  const end = newline < 0 ? value.length : newline;
  range.setStart(text, start);
  range.setEnd(text, end);
  return range;
}

function selectionFor(e: React.MouseEvent<HTMLElement>): Range | null {
  if (e.detail < 3) return null;
  if (e.detail === 3) return lineRangeAt(e.currentTarget, e.clientX, e.clientY);
  const range = document.createRange();
  range.selectNodeContents(e.currentTarget);
  return range;
}

/**
 * Left alone, a triple click selects a paragraph, and the browser decides
 * where it ends: from a code block it runs on into the text after it (and in
 * WebKit, the text around it). Here a triple click selects the clicked line
 * and a fourth click the whole block, both inside the block, like a code
 * editor. The click handler repeats it for browsers that select on click.
 */
const selectOnMultiClick = {
  onMouseDown(e: React.MouseEvent<HTMLElement>) {
    const range = selectionFor(e);
    if (!range) return;
    e.preventDefault();
    selectRange(range);
  },
  onClick(e: React.MouseEvent<HTMLElement>) {
    const range = selectionFor(e);
    if (range) selectRange(range);
  },
};

/**
 * A ``` block with a copy button in its top-right corner. The button shows on
 * hover (or keyboard focus) and turns into a check for a moment once copied.
 */
function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <div className={S.codeBlockWrap}>
      <code className={S.codeBlock} {...selectOnMultiClick}>
        {code}
      </code>
      <Button
        variant="clear"
        size="s"
        square
        className={S.copyButton}
        aria-label={copied ? 'Copied' : 'Copy code'}
        title={copied ? 'Copied' : 'Copy code'}
        onClick={copy}
      >
        <Icon type={copied ? 'check' : 'copy'} size="s" />
      </Button>
    </div>
  );
}

function applyInjectors(
  text: string,
  injectors: Injector[]
): React.ReactNode[] {
  let result: React.ReactNode[] = [text];
  injectors.forEach(fn => {
    let i = 0;
    while (i < result.length) {
      const item = result[i];
      if (typeof item === 'string') {
        const res = fn(item);
        if (!res) {
          i++;
          continue;
        }
        const { elem, index, length } = res;
        if (index >= 0 && length > 0) {
          const before = item.substring(0, index);
          const after = item.substring(index + length);
          result.splice(i, 1, before, elem, after);
          // Stay on `before`: it can hold more matches (inline code before a
          // ``` block that ends the text), then go on to `after`.
          continue;
        }
      }
      i++;
    }
  });
  return result;
}

export function FormattedText({
  text,
  className,
  onButtonClick,
  quotes,
  injectors,
  breaks = true,
  renderLink,
}: FormattedTextProps) {
  // Without `<br>`s the text keeps its own newlines (pre-wrap), so a block, such
  // as a table, swallows the blank lines after it instead of showing them.
  const blankLinesAfter = (content: string, from: number) =>
    breaks ? 0 : content.slice(from).match(/^\s*/)![0].length;

  /**
   * A run of `> ` lines, grayed with a bar down its left side. The blank lines
   * after it go with it: the quote is a block, so the text after it starts on
   * the next line anyway, and a blank line there would only show as a gap.
   */
  const injectQuote = (content: string): InjectionResult => {
    const matches = content.match(
      /(?:^|\n)(>[^\n]*(?:\n>[^\n]*)*)(?:\n(?:[ \t\r]*\n)*|$)/
    );
    if (!matches) return null;
    const lines = matches[1]
      .split('\n')
      .map(line => line.replace(/^>[ \t]?/, ''));
    return {
      elem: (
        <div className={S.quote} data-quote>
          {lines.join('\n')}
        </div>
      ),
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const injectLines = (content: string): InjectionResult => {
    const matches = content.match(/(^|\n)---[ \t]*(?:\n|$)/);
    if (!matches) return null;
    return {
      elem: <div className={S.line} />,
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const injectBullet = (content: string): InjectionResult => {
    const matches = content.match(/(\n|^)([ \t]*)(-|\*|\+)\s/);
    if (!matches) return null;
    return {
      elem: (
        <>
          {matches[1] === '\n' && <br />}
          <div className={S.bullet} />
        </>
      ),
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const injectNumbered = (content: string): InjectionResult => {
    const matches = content.match(/(\n|^)([ \t]*)(\d+)\.\s+/);
    if (!matches) return null;
    return {
      elem: (
        <>
          {matches[1] === '\n' && <br />}
          <span className={S.numberedIndex}>{matches[3]}.</span>
        </>
      ),
      index: matches.index!,
      length: matches[0].length,
    };
  };

  // Runs before links, so `**https://x.com**` is a bold link and the closing
  // `**` never ends up in the URL; the bold text gets its links and italics.
  const injectBold = (content: string): InjectionResult => {
    const matches = content.match(/\*\*(.*?)\*\*/);
    if (!matches) return null;
    const end = matches.index! + matches[0].length;
    // A bold markdown link label, `[**x**](url)`: the link takes it whole.
    if (content[matches.index! - 1] === '[' && content.startsWith('](', end))
      return null;
    return {
      elem: React.createElement(
        'strong',
        {},
        ...applyInjectors(matches[1], [injectLinks, injectItalic])
      ),
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const injectItalic = (content: string): InjectionResult => {
    const matches = content.match(/\*(.*?)\*/);
    if (!matches) return null;
    return {
      elem: <em>{matches[1]}</em>,
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const injectCodeFence = (content: string): InjectionResult => {
    const multiline = content.match(/```(\w+)?[\s\n]*([\s\S]*?)```/);
    if (!multiline) return null;
    return {
      elem: <CodeBlock code={multiline[2].trim()} />,
      index: multiline.index!,
      length: multiline[0].length,
    };
  };

  const injectInlineCode = (content: string): InjectionResult => {
    const inline = content.match(/`([^`\n]+)`/);
    if (!inline) return null;
    return {
      elem: <code className={S.codeInline}>{inline[1]}</code>,
      index: inline.index!,
      length: inline[0].length,
    };
  };

  const injectPrettyJson = (content: string): InjectionResult => {
    let searchFrom = 0;
    while (searchFrom < content.length) {
      let start = -1;
      for (let j = searchFrom; j < content.length; j++) {
        if (content[j] === '{' || content[j] === '[') {
          start = j;
          break;
        }
      }
      if (start < 0) return null;
      const endExclusive = findJsonEndExclusive(content, start);
      if (endExclusive < 0) {
        searchFrom = start + 1;
        continue;
      }
      const slice = content.slice(start, endExclusive);
      try {
        const parsed = JSON.parse(slice);
        return {
          elem: (
            <pre className={S.jsonPre} {...selectOnMultiClick}>
              {JSON.stringify(parsed, null, 2)}
            </pre>
          ),
          index: start,
          length: slice.length,
        };
      } catch {
        searchFrom = start + 1;
      }
    }
    return null;
  };

  const renderLinkElem = (href: string, text: string): React.ReactNode =>
    renderLink ? (
      renderLink({ href, text })
    ) : (
      <Tooltip content={href} direction="top">
        <Link href={href} inline target="_blank">
          {text}
        </Link>
      </Tooltip>
    );

  const injectLinks = (content: string): InjectionResult => {
    const markdown = content.match(/\[([^\]]+)\]\(([^)]+)\)/);
    if (markdown) {
      let url = markdown[2];
      if (url.startsWith('www.')) url = `https://${url}`;
      url = hrefForFormattedLink(url);
      return {
        elem: renderLinkElem(url, markdown[1]),
        index: markdown.index!,
        length: markdown[0].length,
      };
    }
    const bareDomainTlds =
      'com|org|net|edu|gov|mil|int|info|biz|co|io|ai|app|dev|me|tv|cc|ly|sh|so|gg|fm|ws|xyz|tech|cloud|store|online|site|shop|blog|news|link|page|uk|us|ca|de|fr|jp|cn|ru|br|in|au|it|es|nl|se|no|fi|pl|ch|be|at|dk|cz|gr|hu|ie|pt|ro|tr|kr|mx|za|sg|hk|tw|nz|il|ae|ua';
    const urlRe = new RegExp(
      `(https?:\\/\\/[^\\s<>"']+|www\\.[^\\s<>"']+|[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\\.(?:${bareDomainTlds})\\b[^\\s<>"']*)`,
      'gi'
    );
    let matches: RegExpExecArray | null;
    while ((matches = urlRe.exec(content))) {
      // The domain of an email address (`contact@x.com`) is not a website link.
      if (matches.index > 0 && content[matches.index - 1] === '@') continue;
      const text = trimLinkTail(matches[0]);
      if (!text) continue;
      // `docs/notes.md`, `run.sh`: file names and paths, not websites.
      if (!isTextLink(content, matches.index, text)) continue;
      let url = text;
      if (url.startsWith('www.')) url = `https://${url}`;
      url = hrefForFormattedLink(url);
      return {
        elem: renderLinkElem(url, text),
        index: matches.index,
        length: text.length,
      };
    }
    return null;
  };

  const injectBreaks = (content: string): InjectionResult => {
    const index = content.indexOf('\n');
    if (index < 0) return null;
    return {
      elem: <br />,
      index,
      length: 1,
    };
  };

  const injectButtons = (content: string): InjectionResult => {
    const matches = content.match(/\[(.*?):(.*?)\|([^\]]+)\]/);
    if (!matches) return null;
    const [data, label] = matches[0]
      .replace('[', '')
      .replace(']', '')
      .split('|');
    const [varName, value] = data.split(':');
    return {
      elem: (
        <Button
          variant="default"
          size="s"
          round
          onClick={
            onButtonClick
              ? () => onButtonClick({ text: label, [varName]: value })
              : undefined
          }
        >
          {label}
        </Button>
      ),
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const headingTags = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

  const processCellContent = (value: string, depth = 0): React.ReactNode[] =>
    applyInjectors(value, [
      injectCodeFence,
      // Before inline code and the rest: they split a `### x \`code\`` line,
      // and a heading needs its whole line to match. Its text gets them all.
      ...(depth === 0
        ? [
            (content: string): InjectionResult => {
              const matches = content.match(/(^|\n)(#{1,6})\s+([^\n]+)/);
              if (!matches) return null;
              const Tag = headingTags[Math.min(matches[2].length, 6) - 1];
              return {
                elem: React.createElement(
                  Tag,
                  {},
                  ...processCellContent(matches[3], depth + 1)
                ),
                index: matches.index!,
                length: matches[0].length,
              };
            },
          ]
        : []),
      injectInlineCode,
      ...(injectors ?? []),
      injectPrettyJson,
      injectLines,
      injectBold,
      injectLinks,
      injectItalic,
      injectBullet,
      injectNumbered,
      injectButtons,
    ]);

  const injectHeading = (content: string): InjectionResult => {
    // Without `<br>`s the text keeps its own newlines (pre-wrap), so a heading,
    // which is a block, swallows the blank lines around it instead of leaving
    // an extra empty line.
    const matches = content.match(
      breaks ? /(^|\n)(#{1,6})\s+([^\n]+)/ : /(^|\n+)(#{1,6})[ \t]+([^\n]+)\n*/
    );
    if (!matches) return null;
    const Tag = headingTags[Math.min(matches[2].length, 6) - 1];
    return {
      elem: React.createElement(Tag, {}, ...processCellContent(matches[3], 1)),
      index: matches.index!,
      length: matches[0].length,
    };
  };

  const injectTables = (content: string): InjectionResult => {
    const withSep = content.match(
      /(\n|^)(\|[^\n]+\|[ \t]*\n)(\|[\t :-]+(?:\|[\t :-]+)*\|[ \t]*\n)((?:\|[^\n]+\|[ \t]*\n?)+)/
    );
    const withoutSep = withSep
      ? null
      : content.match(/(\n|^)(\|[^\n]+\|[ \t]*\n)((?:\|[^\n]+\|[ \t]*\n?)+)/);
    const matches = withSep || withoutSep;
    if (!matches) return null;
    const hasSeparator = Boolean(withSep);
    const headerRow = matches[2].trim();
    const dataRows = (hasSeparator ? matches[4] : matches[3]).trim();
    const headers = headerRow
      .split('|')
      .map(cell => cell.trim())
      .slice(1, -1);
    if (headers.length === 0) return null;
    const rows = dataRows
      .split('\n')
      .map(row => row.trim())
      .filter(row => row.startsWith('|') && row.endsWith('|'))
      .map(row =>
        row
          .split('|')
          .map(cell => cell.trim())
          .slice(1, -1)
      )
      .filter(row => row.length > 0);
    if (rows.length === 0) return null;
    const maxCols = Math.max(headers.length, ...rows.map(row => row.length));
    const paddedHeaders = [
      ...headers,
      ...Array(maxCols - headers.length).fill(''),
    ];
    const columns = paddedHeaders.map((header, idx) => ({
      id: `col-${idx}`,
      label: processCellContent(header),
      dataField: `col-${idx}`,
      render: (data: Record<string, unknown>) =>
        processCellContent((data[`col-${idx}`] as string) || ''),
    }));
    const tableData = rows.map((row, rowIdx) => {
      const rowData: Record<string, string> = { id: `row-${rowIdx}` };
      paddedHeaders.forEach((_, colIdx) => {
        rowData[`col-${colIdx}`] = row[colIdx] || '';
      });
      return rowData;
    });
    return {
      elem: (
        <Table
          size="s"
          variant="plain"
          columns={columns}
          data={tableData}
          className={S.table}
        />
      ),
      index: matches.index! + (matches[1]?.length || 0),
      length:
        matches[0].length -
        (matches[1]?.length || 0) +
        blankLinesAfter(content, matches.index! + matches[0].length),
    };
  };

  const nodes = applyInjectors(text, [
    injectTables,
    injectCodeFence,
    // Before inline code and the rest: they split a `### x \`code\`` line,
    // and a heading needs its whole line to match. Its text gets them all.
    injectHeading,
    injectInlineCode,
    ...(injectors ?? []),
    injectPrettyJson,
    // After code, so a `> ` line inside a code block stays code.
    ...(quotes ? [injectQuote] : []),
    injectLines,
    injectBold,
    injectLinks,
    injectItalic,
    injectBullet,
    injectNumbered,
    injectButtons,
    ...(breaks ? [injectBreaks] : []),
  ]);

  // Each text run gets its own <span>. Bare text beside a block (a heading,
  // a bullet, a table) sits in an anonymous block box, and WebKit (Safari,
  // the macOS app) paints no CSS Custom Highlight (`::highlight()`) there:
  // only the text inside elements was highlighted.
  return (
    <div className={className}>
      {nodes.map((node, i) => {
        if (typeof node !== 'string') return node;
        return node ? <span key={`t${i}`}>{node}</span> : null;
      })}
    </div>
  );
}
