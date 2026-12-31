import { useState } from 'react';
import { Draggable } from 'uilib';

const heights = { a: 40, b: 90, c: 60, d: 120, e: 40 };

export default () => {
  const [items, setItems] = useState(Object.keys(heights));

  return (
    <Draggable
      items={items}
      mode="push"
      withHandle
      itemClassName={S.row}
      onChange={setItems}
      renderItem={id => (
        <div style={{ height: heights[id] }}>
          <span data-drag-handle className={S.handle}>
            ⠿
          </span>
          Item {id}
        </div>
      )}
    />
  );
};
