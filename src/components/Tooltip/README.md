# Tooltip Component

Ultra-efficient tooltip system using modern Popover API with fallback support.

## Usage

### Method 1: Global TooltipProvider (Most Efficient)

Add `TooltipProvider` to your app root:

```tsx
import { TooltipProvider } from 'components/Tooltip';

function App() {
  return <TooltipProvider>{/* Your app content */}</TooltipProvider>;
}
```

Then use `data-tooltip` attribute anywhere:

```tsx
<button data-tooltip="Click me!">Button</button>
<span data-tooltip="This is helpful information">Help</span>

// With direction
<button data-tooltip="Save changes" data-tooltip-direction="bottom">Save</button>
<icon data-tooltip="Settings" data-tooltip-direction="left">⚙️</icon>

// With blur effect
<button data-tooltip="Glossy tooltip" data-tooltip-blur>Hover me</button>

// With a tail pointing at the element
<button data-tooltip="Points here" data-tooltip-tail>Hover me</button>

// With a custom show delay (ms, default 300)
<button data-tooltip="Slow" data-tooltip-delay="800">Hover me</button>
```

### Method 2: Individual Tooltip Component

For more control over specific tooltips:

```tsx
import { Tooltip } from 'components/Tooltip';

<Tooltip content="Custom tooltip" delay={500}>
  <button>Hover me</button>
</Tooltip>;

// With direction
<Tooltip content="Delete item" direction="right">
  <button>🗑️</button>
</Tooltip>;

// With a tail (arrow) pointing at the trigger
<Tooltip content="Points at the button" direction="bottom-right" tail>
  <button>Hover me</button>
</Tooltip>;

// With blur effect
<Tooltip content="Modern tooltip" blur>
  <button>Click</button>
</Tooltip>;
```

## Props

### TooltipProvider

- `data-tooltip`: Tooltip content
- `data-tooltip-direction`: `top` | `bottom` | `left` | `right` (default: `top`)
- `data-tooltip-blur`: Enable backdrop blur effect (no value needed)
- `data-tooltip-delay`: Delay before showing, in ms (default: 300)
- `data-tooltip-tail`: Show a tail pointing at the element (no value needed)

### Tooltip Component

- `content`: Tooltip text or React node
- `delay`: Delay in ms between hover/focus and the tooltip appearing (default: 0). Leaving the trigger before it elapses cancels the show; hiding is immediate.
- `direction`: `top` | `bottom` | `left` | `right` | `bottom-right` | `bottom-left` | `top-right` | `top-left` (default: `top`). `bottom-right` opens below from the trigger's left edge, `bottom-left` ends at its right edge.
- `blur`: Enable backdrop blur effect (default: `false`)
- `tail`: Show a small arrow on the side facing the trigger, aimed at its center even when the tooltip is shifted to stay on screen (default: `false`). Ignored with `overTrigger`.

## Features

- **Ultra-lightweight**: Single tooltip element reused globally
- **Modern API**: Uses native Popover API with automatic fallback
- **Accessible**: Keyboard support (focus/blur)
- **Performant**: Event delegation, no React re-renders
- **Customizable**: Delay timing, styling via CSS
- **Smart positioning**: Auto-adjusts to stay within viewport
- **Directional**: Support for top, bottom, left, right placement
- **Blur effect**: Modern glassmorphism with backdrop-filter

## Performance

- Only 1 DOM element for all tooltips when using `TooltipProvider`
- Event delegation reduces memory usage
- No React re-renders on hover
- Native browser positioning
