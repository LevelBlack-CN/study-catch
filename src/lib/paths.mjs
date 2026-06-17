import { resolve, normalize, sep } from 'node:path';
import { homedir } from 'node:os';
import { accessSync, statSync, constants as fsConstants } from 'node:fs';
import { StudyCatchError } from './errors.mjs';

export function expandHome(inputPath) {
  if (typeof inputPath !== 'string') return inputPath;
  if (inputPath === '~') return homedir();
  if (inputPath.startsWith('~/') || inputPath.startsWith('~\\')) {
    return homedir() + inputPath.slice(1);
  }
  return inputPath;
}

export function normalizeAbsolutePath(inputPath, { cwd } = {}) {
  const expanded = expandHome(inputPath);
  return normalize(resolve(cwd ?? process.cwd(), expanded));
}

export function isPathInside(parentPath, childPath) {
  const normParent = normalize(parentPath) + sep;
  const normChild = normalize(childPath) + sep;
  return normChild === normParent || normChild.startsWith(normParent);
}

export function assertPathInside(parentPath, childPath, errorCode) {
  if (!isPathInside(parentPath, childPath)) {
    throw new StudyCatchError(errorCode, `Target path must remain inside the allowed root.`, {});
  }
}

export function assertPathOutside(parentPath, childPath, errorCode) {
  if (isPathInside(parentPath, childPath)) {
    throw new StudyCatchError(errorCode, `Target path must remain outside the restricted root.`, {});
  }
}

export function assertExistingDirectory(targetPath, errorCode) {
  let stat;
  try {
    stat = statSync(targetPath);
  } catch {
    throw new StudyCatchError(errorCode, `Directory does not exist.`, {});
  }
  if (!stat.isDirectory()) {
    throw new StudyCatchError(errorCode, `Path is not a directory.`, {});
  }
}

export function assertWritableDirectory(targetPath, errorCode) {
  const codes = typeof errorCode === 'string'
    ? { missing: errorCode, notWritable: errorCode }
    : errorCode;
  let stat;
  try {
    stat = statSync(targetPath);
  } catch {
    throw new StudyCatchError(codes.missing, 'Directory does not exist. Create it first (for example with `mkdir -p`), or pick a path inside the current host’s writable workspace.', {});
  }
  if (!stat.isDirectory()) {
    throw new StudyCatchError(codes.missing, 'Path is not a directory.', {});
  }
  try {
    accessSync(targetPath, fsConstants.W_OK);
  } catch {
    throw new StudyCatchError(
      codes.notWritable,
      'The directory exists, but the current host process cannot write to it. Choose a path inside the host’s writable workspace or open that directory as the active workspace. Do not use sudo, chmod, or chown to bypass.',
      {}
    );
  }
}

export function assertSafeRelativePath(relPath, errorCode) {
  if (typeof relPath !== 'string' || relPath.trim() === '') {
    throw new StudyCatchError(errorCode, 'Relative path must be a non-empty string.', {});
  }
  if (relPath.includes('..')) {
    throw new StudyCatchError(errorCode, 'Relative path must not contain "..".', {});
  }
  if (relPath.startsWith('/') || relPath.startsWith('~')) {
    throw new StudyCatchError(errorCode, 'Relative path must not be absolute.', {});
  }
  if (relPath.includes('\0')) {
    throw new StudyCatchError(errorCode, 'Relative path must not contain null bytes.', {});
  }
}

export function resolveInsideRoot(root, relPath, errorCode) {
  assertSafeRelativePath(relPath, errorCode);
  const resolved = resolve(root, relPath);
  assertPathInside(root, resolved, errorCode);
  return resolved;
}

export function redactAbsolutePath(absPath, root) {
  const normRoot = normalize(root);
  const normPath = normalize(absPath);
  if (normPath === normRoot) return '/';
  if (normPath.startsWith(normRoot + sep)) {
    return normPath.slice(normRoot.length);
  }
  return absPath;
}
