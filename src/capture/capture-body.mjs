import { StudyCatchError } from '../lib/errors.mjs';

const VALID_INPUT_TYPES = Object.freeze(['text', 'voice', 'handwritten-photo']);
const RESERVED_INPUT_TYPES = Object.freeze(['image', 'file', 'markdown-import']);

const INPUT_TYPE_DEFAULTS = Object.freeze({
  text: { review_status: 'not-required', source_fidelity: 'text-original' },
  voice: { review_status: 'not-required', source_fidelity: 'transcript-only' },
  'handwritten-photo': { review_status: 'needs-review', source_fidelity: 'original-preserved' }
});

const VALID_PRODUCER = Object.freeze([
  'user',
  'agent-faithful',
  'agent-derived',
  'agent-original',
  'external-extracted'
]);

const PRODUCER_DEFAULTS = Object.freeze({
  text: 'user',
  voice: 'user',
  'handwritten-photo': 'external-extracted'
});

// Allowed source_fidelity per producer. Keys not listed may use any existing fidelity value.
const PRODUCER_FIDELITY_CONSTRAINT = Object.freeze({
  'agent-faithful': ['transformed'],
  'agent-derived': ['generated'],
  'agent-original': ['generated']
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

export function validateProducer(producer) {
  if (!producer) {
    throw new StudyCatchError('CAPTURE_PRODUCER_REQUIRED', 'producer is required for new captures.', {});
  }
  if (!VALID_PRODUCER.includes(producer)) {
    throw new StudyCatchError('CAPTURE_PRODUCER_INVALID', `producer must be one of: ${VALID_PRODUCER.join(', ')}. Got: "${producer}".`, { producer });
  }
  return producer;
}

export function applyProducerDefaults(record) {
  if (record.producer) {
    return { record, defaulted: false };
  }
  const producer = PRODUCER_DEFAULTS[record.input_type];
  if (!producer) {
    return { record, defaulted: false };
  }
  return { record: { ...record, producer }, defaulted: true };
}

// Cross-validate producer against source_fidelity and review_status.
// Returns the (possibly adjusted) record. Throws on hard mismatches.
// For agent-* producers with review_status === 'not-required', the record is
// auto-adjusted to review_status === 'needs-review' to enforce the rule that
// agent-generated content must always be reviewed. This is silent unless the
// caller explicitly inspects the diff.
export function validateProducerCrossFields(record) {
  const producer = record.producer;
  if (!producer) return record;

  const isAgentProducer = producer === 'agent-faithful'
    || producer === 'agent-derived'
    || producer === 'agent-original';

  if (isAgentProducer) {
    const allowed = PRODUCER_FIDELITY_CONSTRAINT[producer];
    if (record.source_fidelity && !allowed.includes(record.source_fidelity)) {
      throw new StudyCatchError(
        'CAPTURE_PRODUCER_FIDELITY_MISMATCH',
        `producer "${producer}" requires source_fidelity to be one of: ${allowed.join(', ')}. Got: "${record.source_fidelity}".`,
        { producer, source_fidelity: record.source_fidelity, allowed }
      );
    }
    if (record.review_status === 'not-required') {
      return { ...record, review_status: 'needs-review' };
    }
  }
  return record;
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

export { VALID_INPUT_TYPES, RESERVED_INPUT_TYPES, VALID_PRODUCER, PRODUCER_DEFAULTS, PRODUCER_FIDELITY_CONSTRAINT };
