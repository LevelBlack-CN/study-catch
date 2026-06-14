import { StudyCatchError } from '../lib/errors.mjs';

const VALID_MATERIAL_TYPES = Object.freeze(['pdf', 'markdown', 'txt', 'image']);
const VALID_EXTRACTION_STATUS = Object.freeze(['pending', 'extracted', 'needs-review', 'unsupported', 'failed']);
const VALID_REVIEW_STATUS = Object.freeze(['not-required', 'needs-review', 'confirmed', 'rejected']);
const VALID_VISIBILITY = Object.freeze(['private', 'local', 'shareable']);

const EXT_TO_TYPE = Object.freeze({
  '.pdf': 'pdf',
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.txt': 'txt',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
  '.webp': 'image',
  '.heic': 'image'
});

const TYPE_TO_EXTRACTION = Object.freeze({
  pdf: 'deferred',
  markdown: 'native',
  txt: 'native',
  image: 'deferred'
});

export function resolveMaterialTypeFromExt(filename) {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot === -1) return null;
  const ext = filename.slice(lastDot).toLowerCase();
  return EXT_TO_TYPE[ext] ?? null;
}

export function resolveExtFromFilename(filename) {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot === -1) return '';
  return filename.slice(lastDot).toLowerCase();
}

export function assertMaterialTypeCompatible(declaredType, inferredType) {
  if (declaredType && inferredType && declaredType !== inferredType) {
    throw new StudyCatchError('MATERIAL_TYPE_CONFLICT', 'Declared material_type does not match the file extension.', {
      declared: declaredType,
      inferred: inferredType
    });
  }
}

export function validateMaterialType(value) {
  if (!value) {
    throw new StudyCatchError('MATERIAL_TYPE_REQUIRED', 'material_type is required.', {});
  }
  if (!VALID_MATERIAL_TYPES.includes(value)) {
    throw new StudyCatchError('MATERIAL_TYPE_INVALID', `material_type must be one of: ${VALID_MATERIAL_TYPES.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function extractionStrategyFor(materialType) {
  return TYPE_TO_EXTRACTION[materialType] ?? 'deferred';
}

export function buildMaterialBody(description) {
  if (!description || typeof description !== 'string' || description.trim() === '') return '';
  return description;
}

export function validateExtractionStatus(value) {
  if (!VALID_EXTRACTION_STATUS.includes(value)) {
    throw new StudyCatchError('MATERIAL_EXTRACTION_STATUS_INVALID', `extraction_status must be one of: ${VALID_EXTRACTION_STATUS.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function validateReviewStatus(value) {
  if (!VALID_REVIEW_STATUS.includes(value)) {
    throw new StudyCatchError('MATERIAL_REVIEW_STATUS_INVALID', `review_status must be one of: ${VALID_REVIEW_STATUS.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function validateVisibility(value) {
  if (!VALID_VISIBILITY.includes(value)) {
    throw new StudyCatchError('MATERIAL_VISIBILITY_INVALID', `visibility must be one of: ${VALID_VISIBILITY.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export {
  VALID_MATERIAL_TYPES,
  VALID_EXTRACTION_STATUS,
  VALID_REVIEW_STATUS,
  VALID_VISIBILITY
};
