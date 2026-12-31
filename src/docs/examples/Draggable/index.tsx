import { Heading, Link } from 'uilib';
import { ComponentLayout, TypesTable } from 'docs/components';

import basic from '!!raw-loader!./Basic';
import handle from '!!raw-loader!./Handle';
import push from '!!raw-loader!./Push';

import S from './styles.styl';

const name = 'Draggable';
const examples = [
  { id: 'basic', label: 'Basic', code: basic },
  { id: 'push', label: 'Push', code: push },
  { id: 'handle', label: 'Handle', code: handle },
];

const Docs = () => (
  <>
    <p>Draggable</p>

    <Link href="/basic">Demo</Link>

    {/* <Heading id="props" text="Props" /> */}
    {/* <TypesTable scope={name} type="Props" /> */}
  </>
);

export default () => (
  <ComponentLayout name={name} docs={Docs} examples={examples} scope={{ S }} />
);
