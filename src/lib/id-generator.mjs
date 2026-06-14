import { randomBytes } from 'node:crypto';
import { StudyCatchError } from './errors.mjs';

const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const RANDOM_SUFFIX_LEN = 4;

function randomSuffix() {
  let s = '';
  for (let i = 0; i < RANDOM_SUFFIX_LEN; i++) {
    s += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return s;
}

function dateStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function timeStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateStamp()}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function generateTopicId() {
  return `topic-${dateStamp()}-${randomSuffix()}`;
}

export function generateCaptureId() {
  return `cap-${timeStamp()}-${randomSuffix()}`;
}

export function generateCorrectionId() {
  return `corr-${timeStamp()}-${randomSuffix()}`;
}

export function formatTimestampIdPart(date) {
  const d = date ?? new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function generateTimestampedId(prefix, { now = new Date(), randomSuffix: suffix } = {}) {
  const ts = formatTimestampIdPart(now);
  const rnd = suffix ?? randomBytes(2).toString('hex').slice(0, RANDOM_SUFFIX_LEN);
  return `${prefix}-${ts}-${rnd}`;
}

export function validateObjectId(value, { prefix, code = 'OBJECT_ID_INVALID' } = {}) {
  if (!value || typeof value !== 'string') {
    throw new StudyCatchError(code, 'Object ID must be a non-empty string.', {});
  }
  if (prefix && !value.startsWith(prefix + '-')) {
    throw new StudyCatchError(code, `Object ID must start with "${prefix}-". Got: "${value}".`, {});
  }
  return value;
}
