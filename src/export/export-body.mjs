import { resolve, normalize, sep, basename } from 'node:path';
import { existsSync } from 'node:fs';
import { StudyCatchError } from '../lib/errors.mjs';

const VALID_EXPORT_FORMATS = Object.freeze(['markdown', 'markmap']);

const DEFERRED_FORMATS = Object.freeze(['pdf', 'png', 'html', 'docx']);

export function validateExportFormat(value) {
  if (!value) return 'markdown';
  if (DEFERRED_FORMATS.includes(value)) {
    throw new StudyCatchError(
      'EXPORT_FORMAT_INVALID',
      `Format "${value}" is deferred from v0.1. Use --format markdown or --format markmap.`,
      { value, deferred: true }
    );
  }
  if (!VALID_EXPORT_FORMATS.includes(value)) {
    throw new StudyCatchError(
      'EXPORT_FORMAT_INVALID',
      `Format must be one of: ${VALID_EXPORT_FORMATS.join(', ')}. Got: "${value}".`,
      { value }
    );
  }
  return value;
}

export function assertExportScope({ topicId, digestId, interactionId }) {
  const set = [];
  if (topicId) set.push('topic_id');
  if (digestId) set.push('digest_id');
  if (interactionId) set.push('interaction_id');

  if (set.length === 0) {
    throw new StudyCatchError(
      'EXPORT_SCOPE_REQUIRED',
      'Exactly one scope is required for export markmap: --topic-id, --digest-id, or --interaction-id.',
      {}
    );
  }
  if (set.length > 1) {
    throw new StudyCatchError(
      'EXPORT_SCOPE_CONFLICT',
      `Only one scope may be set. Got: ${set.join(', ')}.`,
      { provided: set }
    );
  }
  return set[0];
}

const SANITIZE_FILENAME_PATTERN = /[^a-z0-9.-]/g;

export function sanitizeExportFilename(rawName) {
  if (typeof rawName !== 'string' || rawName.trim() === '') {
    return '';
  }
  const lowered = rawName.toLowerCase();
  const cleaned = lowered
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(SANITIZE_FILENAME_PATTERN, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 128);
}

export function resolveExportOutPath({
  dataRoot,
  topicId,
  defaultDir,
  requestedOutPath,
  defaultFilename,
  errorCode = 'EXPORT_PATH_INVALID'
}) {
  if (requestedOutPath && typeof requestedOutPath === 'string' && requestedOutPath.trim() !== '') {
    if (requestedOutPath.startsWith('/') || requestedOutPath.startsWith('~')) {
      throw new StudyCatchError(
        'EXPORT_PATH_NOT_RELATIVE',
        `--out must be a relative path inside the data root. Got: "${requestedOutPath}".`,
        { value: requestedOutPath }
      );
    }
    if (requestedOutPath.includes('..')) {
      throw new StudyCatchError(
        'EXPORT_PATH_OUTSIDE_DATA_ROOT',
        `--out must not contain "..". Got: "${requestedOutPath}".`,
        { value: requestedOutPath }
      );
    }
    if (requestedOutPath.includes('\0')) {
      throw new StudyCatchError(
        'EXPORT_PATH_OUTSIDE_DATA_ROOT',
        `--out must not contain null bytes.`,
        { value: requestedOutPath }
      );
    }

    const resolved = resolve(dataRoot, requestedOutPath);
    const normRoot = normalize(dataRoot) + sep;
    const normResolved = normalize(resolved) + sep;
    if (normResolved !== normRoot && !normResolved.startsWith(normRoot)) {
      throw new StudyCatchError(
        'EXPORT_PATH_OUTSIDE_DATA_ROOT',
        `--out resolves outside the data root.`,
        { value: requestedOutPath }
      );
    }
    return { resolvedPath: resolved, relativePath: requestedOutPath };
  }

  const baseDir = defaultDir ?? 'reports/exports';
  const filename = defaultFilename ?? sanitizeExportFilename(`export-${Date.now()}`) + '.md';
  const resolvedPath = resolve(dataRoot, baseDir, filename);
  const relativePath = normalize(joinRelative(baseDir, filename));
  return { resolvedPath, relativePath };
}

function joinRelative(dir, file) {
  const cleanDir = dir.replace(/^\/+|\/+$/g, '');
  const cleanFile = basename(file);
  return `${cleanDir}/${cleanFile}`;
}

export function assertNoExistingFile(resolvedPath) {
  if (existsSync(resolvedPath)) {
    throw new StudyCatchError(
      'EXPORT_FILE_EXISTS',
      `Target file already exists (no overwrite in v0.1): ${resolvedPath}`,
      {}
    );
  }
}

export function assertMarkmapIncludePrivateAllowed(includePrivate, format) {
  if (format === 'markmap' && (includePrivate === true || includePrivate === 'true')) {
    throw new StudyCatchError(
      'MARKMAP_INCLUDE_PRIVATE_FORBIDDEN',
      'Markmap output is always shareable-safe in v0.1. Use --format markdown --include-private for local private export.',
      {}
    );
  }
}

export {
  VALID_EXPORT_FORMATS,
  DEFERRED_FORMATS
};
