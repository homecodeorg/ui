import { Button, Tooltip } from 'uilib';

export default () => (
  <>
    {['default', 'primary', 'outlined'].map(variant => (
      <Tooltip
        content="Keeps its own color, whatever the button's label color is"
        key={variant}
      >
        <Button className={S.item} variant={variant} round>
          {variant}
        </Button>
      </Tooltip>
    ))}
  </>
);
