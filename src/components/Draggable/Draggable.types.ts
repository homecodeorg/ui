import { ReactNode } from 'react';

export type Mode = 'swap' | 'push';

export type Props = {
  items: string[];
  className?: string;
  itemClassName?: string;
  // Whether the draggable items are disabled
  disabled?: boolean;
  // What the item under the dragged one does:
  // - swap: takes the dragged item's place (default)
  // - push: the items in between move over to make room
  mode?: Mode;
  // Only elements with the `data-drag-handle` attribute start a drag.
  // The rest of the item keeps its clicks, text selection and touch scroll
  withHandle?: boolean;
  // Callback to render each item
  // - id: The id from items array
  // - isActive: Whether the item is being dragged (until it lands)
  renderItem: (id: string, index: number, isActive: boolean) => ReactNode;
  // Renders the list yourself (e.g. a virtualized one): place `row(index)`
  // for every item. The dragged row must stay mounted while it is dragged
  renderList?: (row: (index: number) => ReactNode) => ReactNode;
  // Called when dragging starts
  onDragStart?: (id: string) => void;
  // Called when dragging ends and the item has landed
  onDragEnd?: (id: string) => void;
  // Called when the order of items changes
  onChange: (items: string[]) => void;
  // Additional children to render
  children?: ReactNode;
};
