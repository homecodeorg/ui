import type { ReactNode, ComponentType } from 'react';
import type { Size } from 'uilib/types';

export type ImportData = Record<string, any>;

export type Loader = () => Promise<ImportData>;
type RenderFunction = (importData: ImportData) => ReactNode;
export type Props = {
  // Function that returns a Promise which resolves to the content to be lazy loaded.
  loader: Loader;
  // Cache key for the loaded module. Defaults to the loader's source, so an
  // inline `() => import('./Page')` is loaded once. Set it when one loader
  // source loads different modules (e.g. `() => import(`./pages/${name}`)`).
  id?: string;
  // Function that will be called with the loaded node (same as children).
  render?: RenderFunction;
  // Children that will be rendered.
  children?: ReactNode | RenderFunction;
  // Rendered when loading fails (e.g. a chunk is gone after a deploy).
  // A function gets `retry` and the error. Defaults to a retry button.
  errorElem?: ReactNode | ((retry: () => void, error: unknown) => ReactNode);
  // Delay (ms) before the Spinner (or progressElem) is shown while loading.
  spinnerTimeout?: number;
  // Size of the Spinner
  size?: Size;
  // Element that will be rendered while the content is loading.
  progressElem?: ReactNode;
  // Whether to hide the Spinner while the content is loading.
  hideSpinner?: boolean;
};
