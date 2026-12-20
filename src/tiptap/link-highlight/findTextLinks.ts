import { find } from 'linkifyjs';

/**
 * File extensions that are also top-level domains (`.md` is Moldova, `.py`
 * Paraguay, `.rs` Serbia, `.sh` Saint Helena...). A bare `notes.md` or
 * `install.sh` is far more often a file than a website, so it is only linked
 * when written with `http(s)://` or `www.`. Names that are not real TLDs are
 * listed too so the rule keeps holding if one gets delegated.
 */
const FILE_EXTENSIONS = new Set([
  'bat',
  'c',
  'cfg',
  'cjs',
  'conf',
  'cpp',
  'cs',
  'css',
  'csv',
  'env',
  'go',
  'gz',
  'h',
  'hpp',
  'html',
  'ini',
  'java',
  'js',
  'json',
  'jsx',
  'kt',
  'less',
  'lock',
  'log',
  'lua',
  'md',
  'mdx',
  'mjs',
  'mov',
  'php',
  'pl',
  'pm',
  'ps1',
  'py',
  'rb',
  'rs',
  'sass',
  'scss',
  'sh',
  'sql',
  'styl',
  'svg',
  'swift',
  'tar',
  'tf',
  'toml',
  'ts',
  'tsx',
  'txt',
  'vue',
  'xml',
  'yaml',
  'yml',
  'zip',
  'zsh',
]);

/** Characters that make a following "domain" part of a path or file name. */
const PATH_CHARS = /[\\/_~]/;

function hasSchemeOrWww(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || /^www\./i.test(value);
}

/** `notes.md`, `scripts/run.sh` style text: a bare name ending in a file extension. */
export function isBareFileName(value: string): boolean {
  if (hasSchemeOrWww(value)) return false;
  // Trailing punctuation (`setup.sh,`) can come with regex matches.
  const host = value.split(/[/?#:]/)[0].replace(/[^a-z0-9]+$/i, '');
  const tld = host.slice(host.lastIndexOf('.') + 1).toLowerCase();
  return FILE_EXTENSIONS.has(tld);
}

/**
 * Whether a link found by linkify at `start` should stay a link. Bare names
 * (no scheme, no `www.`) are dropped when they continue a path such as
 * `docs/marketing/channels.md`, or when they end in a file extension.
 */
export function isTextLink(
  text: string,
  start: number,
  value: string
): boolean {
  if (hasSchemeOrWww(value)) return true;
  if (start > 0 && PATH_CHARS.test(text[start - 1])) return false;
  return !isBareFileName(value);
}

/** linkify `find(text, 'url')` without file names and path parts. */
export function findTextLinks(text: string) {
  return find(text, 'url').filter(link =>
    isTextLink(text, link.start, link.value)
  );
}
