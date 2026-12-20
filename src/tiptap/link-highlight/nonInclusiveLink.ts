import { markPasteRule } from '@tiptap/core';
import { Link, isAllowedUri } from '@tiptap/extension-link';

import { findTextLinks, isBareFileName } from './findTextLinks';

/**
 * Link with autolink, but non-inclusive. Stock Link is inclusive whenever
 * autolink is on, so text typed at a link's edge (e.g. before a URL at the
 * start of the line) joins the link. Autolink still re-links the URL itself
 * once a space is typed after it.
 *
 * File names and paths are not linked: `notes.md` or `scripts/run.sh` would
 * otherwise read as websites because `.md` and `.sh` are real domains.
 */
export const NonInclusiveLink = Link.extend({
  inclusive: () => false,

  addOptions() {
    const parent = this.parent!();
    return {
      ...parent,
      shouldAutoLink: (url: string) =>
        parent.shouldAutoLink(url) && !isBareFileName(url),
    };
  },

  addPasteRules() {
    const { protocols, defaultProtocol } = this.options;
    return [
      markPasteRule({
        find: text =>
          findTextLinks(text)
            .filter(
              link =>
                this.options.isAllowedUri(link.value, {
                  defaultValidate: href => !!isAllowedUri(href, protocols),
                  protocols,
                  defaultProtocol,
                }) && this.options.shouldAutoLink(link.value)
            )
            .map(link => ({
              text: link.value,
              index: link.start,
              data: { href: link.href },
            })),
        type: this.type,
        getAttributes: match => ({ href: match.data?.href }),
      }),
    ];
  },
});
