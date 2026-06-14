import { writeFileSync, renameSync, mkdirSync, realpathSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { StudyCatchError } from './errors.mjs';

const TMP_PREFIX = '.study-catch-tmp-';

export function assertNoSymlinkEscape(filePath, allowedRoot, errorCode) {
  if (!existsSync(filePath)) return;
  const real = realpathSync(filePath);
  const realRoot = existsSync(allowedRoot) ? realpathSync(allowedRoot) : normalize(allowedRoot);
  if (real !== realRoot && !real.startsWith(realRoot + '/')) {
    throw new StudyCatchError(errorCode, 'Resolved path escapes the allowed root.', {});
  }
}

export function atomicWriteUtf8(filePath, content, { allowedRoot, errorCode = 'ATOMIC_WRITE_ERROR' } = {}) {
  if (allowedRoot) {
    assertNoSymlinkEscape(filePath, allowedRoot, errorCode);
  }

  const dir = dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  const tmpFile = join(dir, TMP_PREFIX + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.tmp');
  try {
    writeFileSync(tmpFile, content, 'utf8');
    renameSync(tmpFile, filePath);
  } catch (e) {
    try { unlinkSync(tmpFile); } catch {}
    throw new StudyCatchError(errorCode, `Atomic write failed: ${e.message}`, {});
  }
}

export function atomicWriteJson(filePath, data, { allowedRoot, errorCode = 'ATOMIC_WRITE_ERROR' } = {}) {
  const content = JSON.stringify(data, null, 2) + '\n';
  atomicWriteUtf8(filePath, content, { allowedRoot, errorCode });
}
