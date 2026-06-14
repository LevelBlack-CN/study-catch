import { StudyCatchError } from '../lib/errors.mjs';

const VALID_INPUT_TYPES = Object.freeze(['text', 'voice', 'handwritten-photo']);
const RESERVED_INPUT_TYPES = Object.freeze(['image', 'file', 'markdown-import']);

const INPUT_TYPE_DEFAULTS = Object.freeze({
  text: { review_status: 'not-required', source_fidelity: 'text-original' },
  voice: { review_status: 'not-required', source_fidelity: 'transcript-only' },
  'handwritten-photo': { review_status: 'needs-review', source_fidelity: 'original-preserved' }
});

export function validateInputType(inputType) {
  if (!inputType) {
    throw new StudyCatchError('CAPTURE_INPUT_TYPE_REQUIRED', 'input_type is required.', {});
  }
  if (RESERVED_INPUT_TYPES.includes(inputType)) {
    throw new StudyCatchError('CAPTURE_INPUT_TYPE_RESERVED', `input_type "${inputType}" is reserved but not implemented.`, {});
  }
  if (!VALID_INPUT_TYPES.includes(inputType)) {
    throw new StudyCatchError('CAPTURE_INPUT_TYPE_INVALID', `input_type must be one of: ${VALID_INPUT_TYPES.join(', ')}. Got: "${inputType}".`, {});
  }
  return inputType;
}

export function applyInputTypeDefaults(record) {
  const defaults = INPUT_TYPE_DEFAULTS[record.input_type] ?? {};
  const result = { ...defaults };
  for (const [key, val] of Object.entries(record)) {
    if (val !== undefined && val !== null) {
      result[key] = val;
    }
  }
  return result;
}

export function buildCaptureBody(content, originalExtractedText) {
  if (typeof content !== 'string' && !originalExtractedText) return '';
  let body = typeof content === 'string' ? content : '';
  if (originalExtractedText && originalExtractedText !== content) {
    body += `\n\n## Original Extracted Text\n\n${originalExtractedText}`;
  }
  return body;
}

export function appendCorrectionHistory(frontmatter, correction) {
  const merged = mergeCorrectionHistory(frontmatter);
  merged.push(correction);
  frontmatter.correction_history = merged;
  delete frontmatter.corrections;
  return frontmatter;
}

export function mergeCorrectionHistory(frontmatter) {
  const canonical = Array.isArray(frontmatter.correction_history) ? frontmatter.correction_history : [];
  const legacy = Array.isArray(frontmatter.corrections) ? frontmatter.corrections : [];

  if (canonical.length === 0 && legacy.length === 0) return [];
  if (canonical.length === 0) return [...legacy];
  if (legacy.length === 0) return [...canonical];

  const seen = new Set(canonical.map(e => e.correction_id));
  const merged = [...canonical];
  for (const entry of legacy) {
    if (!seen.has(entry.correction_id)) {
      merged.push(entry);
      seen.add(entry.correction_id);
    }
  }
  return merged;
}

export function getEffectiveCaptureText(frontmatter) {
  if (frontmatter.corrected_text) return frontmatter.corrected_text;
  const history = mergeCorrectionHistory(frontmatter);
  const lastCorrect = [...history].reverse().find(e => e.action === 'correct' && e.corrected_text);
  if (lastCorrect) return lastCorrect.corrected_text;
  if (frontmatter.original_extracted_text) return frontmatter.original_extracted_text;
  return frontmatter.content ?? '';
}

export { VALID_INPUT_TYPES, RESERVED_INPUT_TYPES };
