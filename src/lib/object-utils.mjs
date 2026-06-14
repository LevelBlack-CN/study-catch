import { StudyCatchError } from './errors.mjs';

export function pickDefined(obj, keys) {
  const result = {};
  for (const key of keys) {
    if (obj[key] !== undefined) {
      result[key] = obj[key];
    }
  }
  return result;
}

export function requireString(obj, key, errorCode) {
  const val = obj[key];
  if (val === undefined || val === null) {
    throw new StudyCatchError(errorCode, `Field "${key}" is required.`, {});
  }
  if (typeof val !== 'string') {
    throw new StudyCatchError(errorCode, `Field "${key}" must be a string.`, {});
  }
  if (val.trim() === '') {
    throw new StudyCatchError(errorCode, `Field "${key}" must not be empty.`, {});
  }
  return val;
}

export function requireEnum(obj, key, allowed, errorCode) {
  const val = obj[key];
  if (val === undefined) {
    throw new StudyCatchError(errorCode, `Field "${key}" is required.`, {});
  }
  if (!allowed.includes(val)) {
    throw new StudyCatchError(errorCode, `Field "${key}" must be one of: ${allowed.join(', ')}. Got: "${val}".`, {});
  }
  return val;
}

export function optionalEnum(obj, key, allowed, errorCode) {
  const val = obj[key];
  if (val === undefined) return undefined;
  if (!allowed.includes(val)) {
    throw new StudyCatchError(errorCode, `Field "${key}" must be one of: ${allowed.join(', ')}. Got: "${val}".`, {});
  }
  return val;
}

export function optionalString(obj, key) {
  const val = obj[key];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== 'string') return undefined;
  return val;
}

export function requirePlainObject(obj, errorCode) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new StudyCatchError(errorCode, 'Value must be a plain object.', {});
  }
}

export function optionalArray(obj, key) {
  const val = obj[key];
  if (val === undefined || val === null) return [];
  if (!Array.isArray(val)) return [];
  return val;
}

export function assertNoExtraKeys(obj, allowedKeys, errorCode) {
  const keys = Object.keys(obj);
  const extra = keys.filter(k => !allowedKeys.includes(k));
  if (extra.length > 0) {
    throw new StudyCatchError(errorCode, `Unknown fields: ${extra.join(', ')}.`, {});
  }
}

export function nowISO() {
  return new Date().toISOString();
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function assertPlainObject(value, code, message) {
  if (!isPlainObject(value)) {
    throw new StudyCatchError(code ?? 'ASSERT_PLAIN_OBJECT_FAILED', message ?? 'Value must be a plain object.', {});
  }
}

export function assertNonEmptyString(value, code, message) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StudyCatchError(code ?? 'ASSERT_NON_EMPTY_STRING_FAILED', message ?? 'Value must be a non-empty string.', {});
  }
}

export function assertStringArray(value, code, message) {
  if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) {
    throw new StudyCatchError(code ?? 'ASSERT_STRING_ARRAY_FAILED', message ?? 'Value must be an array of strings.', {});
  }
}

export function assertAllowedEnum(value, allowedValues, code, message) {
  if (!allowedValues.includes(value)) {
    throw new StudyCatchError(code ?? 'ASSERT_ALLOWED_ENUM_FAILED', message ?? `Value must be one of: ${allowedValues.join(', ')}. Got: "${value}".`, {});
  }
}

export function assertOptionalBoolean(value, code, message) {
  if (value !== undefined && value !== null && typeof value !== 'boolean') {
    throw new StudyCatchError(code ?? 'ASSERT_OPTIONAL_BOOLEAN_FAILED', message ?? 'Value must be a boolean or undefined.', {});
  }
}

export function sanitizeRelativeReportPath(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (trimmed.startsWith('/')) return trimmed.split('/').pop() ?? '';
  if (trimmed.startsWith('~')) return trimmed.slice(trimmed.indexOf('/') + 1);
  if (trimmed.includes('..')) {
    const parts = trimmed.split('/').filter(p => p !== '..' && p !== '.');
    return parts.join('/');
  }
  return trimmed;
}

export function deepClone(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(deepClone);
  const result = {};
  for (const key of Object.keys(value)) {
    result[key] = deepClone(value[key]);
  }
  return result;
}
