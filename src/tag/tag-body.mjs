import { StudyCatchError } from '../lib/errors.mjs';

const VALID_TAG_TYPES = Object.freeze(['user', 'agent-suggested', 'system', 'relationship']);
const VALID_TAG_STATUS = Object.freeze(['pending', 'confirmed', 'rejected']);
const VALID_VISIBILITY = Object.freeze(['private', 'local', 'shareable']);
const VALID_TARGET_PREFIXES = Object.freeze(['capture', 'material', 'digest', 'topic']);

export function validateTagType(value) {
  if (!value) {
    throw new StudyCatchError('TAG_TYPE_REQUIRED', 'tag_type is required.', {});
  }
  if (!VALID_TAG_TYPES.includes(value)) {
    throw new StudyCatchError('TAG_TYPE_INVALID', `tag_type must be one of: ${VALID_TAG_TYPES.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function validateTagStatus(value) {
  if (!value) {
    throw new StudyCatchError('TAG_STATUS_REQUIRED', 'tag status is required.', {});
  }
  if (!VALID_TAG_STATUS.includes(value)) {
    throw new StudyCatchError('TAG_STATUS_INVALID', `status must be one of: ${VALID_TAG_STATUS.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function validateVisibility(value) {
  if (!value) return 'local';
  if (!VALID_VISIBILITY.includes(value)) {
    throw new StudyCatchError('TAG_VISIBILITY_INVALID', `visibility must be one of: ${VALID_VISIBILITY.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function initialStatusForType(tagType) {
  if (tagType === 'user' || tagType === 'system') return 'confirmed';
  if (tagType === 'agent-suggested' || tagType === 'relationship') return 'pending';
  return 'pending';
}

export function normalizeTargetRefs(refs) {
  if (!Array.isArray(refs)) return [];
  const out = [];
  const seen = new Set();
  for (const ref of refs) {
    if (typeof ref !== 'string' || ref.trim() === '') continue;
    const colon = ref.indexOf(':');
    if (colon <= 0) {
      throw new StudyCatchError('TAG_TARGET_REF_INVALID', `target_ref must be "<type>:<id>". Got: "${ref}".`, {});
    }
    const prefix = ref.slice(0, colon);
    if (!VALID_TARGET_PREFIXES.includes(prefix)) {
      throw new StudyCatchError('TAG_TARGET_REF_TYPE_INVALID', `target_ref prefix must be one of: ${VALID_TARGET_PREFIXES.join(', ')}. Got: "${prefix}".`, {});
    }
    if (seen.has(ref)) continue;
    seen.add(ref);
    out.push(ref);
  }
  return out;
}

export function assertLabel(label) {
  if (typeof label !== 'string' || label.trim() === '') {
    throw new StudyCatchError('TAG_LABEL_REQUIRED', 'label is required and must be a non-empty string.', {});
  }
  return label.trim();
}

export { VALID_TAG_TYPES, VALID_TAG_STATUS, VALID_VISIBILITY };
