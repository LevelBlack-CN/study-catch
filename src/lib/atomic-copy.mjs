import { copyFileSync, renameSync, unlinkSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { StudyCatchError } from './errors.mjs';

const TMP_PREFIX = '.study-catch-tmp-';

export function atomicCopyFile(src, dest, { allowedRoot, errorCode = 'ATOMIC_COPY_ERROR' } = {}) {
  if (!existsSync(src)) {
    throw new StudyCatchError(errorCode, `Source file does not exist.`, {});
  }

  if (allowedRoot && existsSync(dest)) {
    const realDest = realpathSync(dest);
    const realRoot = existsSync(allowedRoot) ? realpathSync(allowedRoot) : normalize(allowedRoot);
    if (realDest !== realRoot && !realDest.startsWith(realRoot + '/')) {
      throw new StudyCatchError(errorCode, 'Destination path escapes the allowed root.', {});
    }
  }

  const dir = dirname(dest);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  const tmpFile = join(dir, TMP_PREFIX + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.tmp');
  try {
    copyFileSync(src, tmpFile);
    renameSync(tmpFile, dest);
  } catch (e) {
    try { unlinkSync(tmpFile); } catch {}
    throw new StudyCatchError(errorCode, `Atomic copy failed: ${e.message}`, {});
  }
}
