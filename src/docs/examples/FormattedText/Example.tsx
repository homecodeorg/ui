import { FormattedText } from 'uilib';

const MARKDOWN = `
# Heading 1
## Heading 2
**Bold**, *italic*, and inline \`code\`.
---
\`\`\`
// Hover the block to copy it
const greet = (name) => \`Hello, \${name}! This line is long enough to wrap.\`;
greet("world");
\`\`\`
---
- Bullet one
- Bullet two
---
1. First
2. Second
---
Markdown link: [uilib](https://uilib.apostol.space)
Bare URL: https://example.com
Result: {"ok":true,"count":3}
| Name | Size |
| --- | --- |
| **Alpha** | \`s\` |
| Beta | m |

---

Continue? [choice:yes|Yes] [choice:no|No]
`;

export default () => <FormattedText text={MARKDOWN} />;
