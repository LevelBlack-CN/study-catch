import { readFileSync } from 'node:fs';
import { parseMarkdownDocument, serializeMarkdownDocument } from './markdown-frontmatter.mjs';
import { atomicWriteUtf8 } from './atomic-write.mjs';

export function readCanonicalMarkdown(filePath) {
  const content = readFileSync(filePath, 'utf8');
  return parseMarkdownDocument(content);
}

export function writeCanonicalMarkdown(filePath, frontmatter, body, { allowedRoot, errorCode } = {}) {
  const content = serializeMarkdownDocument({ frontmatter, body });
  atomicWriteUtf8(filePath, content, { allowedRoot, errorCode });
}
