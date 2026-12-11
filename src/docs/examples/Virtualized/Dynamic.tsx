import { useMemo, useState } from 'react';
import { VirtualizedListScroll, Button } from 'uilib';

const WORDS = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do'.split(' ');

// rows of different heights, keyed by id; opens at row #500
function makeRow(id) {
  const words = 3 + ((id * 7919) % 60);
  return {
    id,
    text: Array.from({ length: words }, (_, i) => WORDS[(id + i) % WORDS.length]).join(' '),
  };
}

export default function Example() {
  const [rows, setRows] = useState(() =>
    Array.from({ length: 1000 }, (_, i) => makeRow(i))
  );
  const getItemKey = useMemo(() => index => rows[index].id, [rows]);

  const prepend = () =>
    setRows(r => [
      ...Array.from({ length: 20 }, (_, i) => makeRow(r[0].id - 20 + i)),
      ...r,
    ]);
  const append = () => setRows(r => [...r, makeRow(r[r.length - 1].id + 1)]);

  return (
    <div className={S.root} style={{ flexDirection: 'column' }}>
      <div style={{ marginLeft: 16, marginBottom: 8 }}>
        <Button onClick={prepend}>Prepend 20</Button>{' '}
        <Button onClick={append}>Append 1</Button>
      </div>
      <VirtualizedListScroll
        className={S.list}
        dynamicHeight
        stickToBottom
        itemHeight={40}
        itemsCount={rows.length}
        totalCount={rows.length}
        getItemKey={getItemKey}
        initialAnchor={{ key: 500, offset: 0 }}
        scrollProps={{ y: true }}
        renderItem={({ key }) => (
          <div style={{ padding: 8 }}>
            <b>#{rows[key].id}</b> {rows[key].text}
          </div>
        )}
      />
    </div>
  );
}
