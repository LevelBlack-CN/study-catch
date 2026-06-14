import { readFileSync, lstatSync, existsSync } from 'node:fs';
import { StudyCatchError } from './errors.mjs';

export function readJsonFile(filePath, errorCode = 'READ_JSON_ERROR') {
  let content;
  try {
    content = readFileSync(filePath, 'utf8');
  } catch {
    throw new StudyCatchError(errorCode, `Failed to read file: ${filePath}`, {});
  }
  try {
    return JSON.parse(content);
  } catch {
    throw new StudyCatchError(errorCode, `Invalid JSON in file: ${filePath}`, {});
  }
}

export function readJsonObject(inputPath) {
  if (!inputPath || typeof inputPath !== 'string') {
    throw new StudyCatchError('INPUT_JSON_PATH_REQUIRED', 'inputPath is required.', {});
  }
  if (!existsSync(inputPath)) {
    throw new StudyCatchError('INPUT_JSON_NOT_FOUND', 'Input file does not exist.', {});
  }
  let stat;
  try {
    stat = lstatSync(inputPath);
  } catch {
    throw new StudyCatchError('INPUT_JSON_NOT_FOUND', 'Cannot stat input file.', {});
  }
  if (!stat.isFile()) {
    throw new StudyCatchError('INPUT_JSON_NOT_FILE', 'Input path is not a regular file.', {});
  }
  if (stat.isSymbolicLink()) {
    throw new StudyCatchError('INPUT_JSON_SYMLINK_FORBIDDEN', 'Input path must not be a symbolic link.', {});
  }
  let content;
  try {
    content = readFileSync(inputPath, 'utf8');
  } catch {
    throw new StudyCatchError('INPUT_JSON_INVALID', 'Failed to read input file.', {});
  }
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new StudyCatchError('INPUT_JSON_INVALID', 'Input file does not contain valid JSON.', {});
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StudyCatchError('INPUT_JSON_OBJECT_REQUIRED', 'Input JSON top-level must be a plain object.', {});
  }
  return parsed;
}
