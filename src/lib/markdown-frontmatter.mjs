import { parseYamlObject } from './yaml-safe.mjs';
import { stringify as yamlStringify } from 'yaml';
import { StudyCatchError } from './errors.mjs';

const FRONTMATTER_DELIM = '---';

const CANONICAL_KEY_ORDER = [
  'id', 'type', 'created_at', 'updated_at',
  'topic_id', 'status', 'source',
  'tags', 'title'
];

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function parseMarkdownDocument(source) {
  if (typeof source !== 'string') {
    throw new StudyCatchError('FRONTMATTER_PARSE_ERROR', 'Input must be a string.', {});
  }

  const text = normalizeLineEndings(source);
  const trimmed = text.trimStart();

  if (!trimmed.startsWith(FRONTMATTER_DELIM + '\n')) {
    return { frontmatter: {}, body: text };
  }

  const afterFirstDelim = trimmed.slice(FRONTMATTER_DELIM.length + 1);
  const closingIdx = afterFirstDelim.indexOf('\n' + FRONTMATTER_DELIM + '\n');

  let yamlText;
  let body;

  if (closingIdx !== -1) {
    yamlText = afterFirstDelim.slice(0, closingIdx);
    const afterClosing = afterFirstDelim.slice(closingIdx + FRONTMATTER_DELIM.length + 1);
    body = afterClosing.replace(/^\n+/, '');
  } else {
    const closingEnd = afterFirstDelim.indexOf('\n' + FRONTMATTER_DELIM);
    if (closingEnd === -1) {
      throw new StudyCatchError('FRONTMATTER_PARSE_ERROR', 'Unclosed frontmatter block.', {});
    }
    yamlText = afterFirstDelim.slice(0, closingEnd);
    const afterClosing = afterFirstDelim.slice(closingEnd + FRONTMATTER_DELIM.length + 1);
    body = afterClosing.replace(/^\n+/, '');
  }

  const frontmatter = parseYamlObject(yamlText, 'FRONTMATTER_PARSE_ERROR');
  return { frontmatter, body };
}

export function serializeMarkdownDocument({ frontmatter, body = '' }) {
  if (!frontmatter || typeof frontmatter !== 'object' || Array.isArray(frontmatter)) {
    throw new StudyCatchError('FRONTMATTER_SERIALIZE_ERROR', 'Frontmatter must be a plain object.', {});
  }

  const ordered = {};
  for (const key of CANONICAL_KEY_ORDER) {
    if (key in frontmatter) ordered[key] = frontmatter[key];
  }
  for (const key of Object.keys(frontmatter)) {
    if (!(key in ordered)) ordered[key] = frontmatter[key];
  }

  const yamlStr = yamlStringify(ordered, { lineWidth: 0 }).trimEnd();
  const normalizedBody = typeof body === 'string' ? body : '';
  const suffix = normalizedBody && !normalizedBody.startsWith('\n') ? '\n' + normalizedBody : normalizedBody;
  const result = FRONTMATTER_DELIM + '\n' + yamlStr + '\n' + FRONTMATTER_DELIM + '\n' + suffix;

  if (!result.endsWith('\n')) return result + '\n';
  return result;
}

export const parseFrontmatter = parseMarkdownDocument;
export const stringifyFrontmatter = (frontmatter, body) => serializeMarkdownDocument({ frontmatter, body });
