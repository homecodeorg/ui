import { Heading } from 'uilib';
import { ComponentLayout } from 'docs/components';

import demo from '!!raw-loader!./Example';
import quotes from '!!raw-loader!./Quotes';
import injectors from '!!raw-loader!./Injectors';
import breaks from '!!raw-loader!./Breaks';
import renderLink from '!!raw-loader!./RenderLink';
import { TypesTable } from 'uilib/docs/components/TypesNavigator/TypesNavigator';

const name = 'FormattedText';

const Docs = () => (
  <>
    <p>
      Renders lightweight markdown: headings, emphasis, code, lists, dividers,
      links, pretty-printed JSON, tables, and optional{' '}
      <code>[name:value|label]</code> action buttons. Hovering a{' '}
      <code>```</code> code block shows a copy button in its top-right corner,
      and, as in a code editor, a triple click selects the clicked line and a
      fourth click the whole block, never the text around it (the same for
      JSON).
    </p>

    <p>
      <code>quotes</code> shows runs of <code>&gt; </code> lines as grayed-out
      quotes. <code>injectors</code> adds your own matchers: each gets the plain
      text outside tables and code blocks (and the cells of tables) and returns{' '}
      <code>{'{ elem, index, length }'}</code> for its first match, or{' '}
      <code>null</code>. They run before the other built-in ones, so they can
      take over JSON or links. <code>breaks</code> (on by default) turns
      newlines into <code>&lt;br&gt;</code>; turn it off when the container is{' '}
      <code>white-space: pre-wrap</code>. <code>renderLink</code> replaces the
      default link (a <code>Link</code> with its URL in a tooltip), e.g. to show
      a preview card.
    </p>

    <Heading id="Props" text="Props" />
    <TypesTable scope={name} type="FormattedTextProps" />
  </>
);

export default () => (
  <ComponentLayout
    name={name}
    docs={Docs}
    examples={[
      { id: 'demo', label: 'Demo', code: demo },
      { id: 'quotes', label: 'Quotes', code: quotes },
      { id: 'injectors', label: 'Injectors', code: injectors },
      { id: 'breaks', label: 'Breaks', code: breaks },
      { id: 'render-link', label: 'Render link', code: renderLink },
    ]}
    scope={{}}
  />
);
