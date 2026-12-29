import { useState } from 'react';
import { Button, Toggle, Tooltip } from 'uilib';

// Laid out like a compass: each button sits where its tooltip opens.
const directions = [
  'top-left',
  'top',
  'top-right',
  'left',
  null,
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
];

export default () => {
  const [tail, setTail] = useState(true);

  return (
    <>
      <Toggle
        label="tail"
        checked={tail}
        onChange={e => setTail(e.currentTarget.checked)}
      />
      <div className={S.compass}>
        {directions.map((direction, i) => (
          <div className={S.compassCell} key={direction ?? i}>
            {direction && (
              <Tooltip content={direction} direction={direction} tail={tail}>
                <Button className={S.compassItem}>{direction}</Button>
              </Tooltip>
            )}
          </div>
        ))}
      </div>
    </>
  );
};
