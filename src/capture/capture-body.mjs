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

const VALID_WRITE_AUTHORIZATION = Object.freeze([
  'direct-user-request',
  'explicit-user-confirmation',
  'legacy-unspecified'
]);

const WRITE_AUTHORIZATION_DEFAULT_PRODUCERS = Object.freeze([
  'user',
  'external-extracted'
]);

const WRITE_AUTHORIZATION_REQUIRED_PRODUCERS = Object.freeze([
  'agent-faithful',
  'agent-derived',
  'agent-original'
]);

// Reference prefixes accepted in derived_from_refs (e.g. "capture:cap-123").
const DERIVED_FROM_REF_PREFIXES = Object.freeze([
  'capture',
  'material'
]);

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

// Validates write_authorization. When { allowLegacy: true } is passed, the
// legacy-unspecified value is accepted (only for in-memory legacy reads).
// For new writes, the caller must NOT pass allowLegacy, so the value
// legacy-unspecified triggers CAPTURE_WRITE_AUTHORIZATION_INVALID.
function validateWriteAuthorization(value, opts = {}) {
  const allowLegacy = opts.allowLegacy === true;
  if (!value) {
    throw new StudyCatchError('CAPTURE_WRITE_AUTHORIZATION_REQUIRED', 'write_authorization is required.', {});
  }
  if (!VALID_WRITE_AUTHORIZATION.includes(value)) {
    throw new StudyCatchError(
      'CAPTURE_WRITE_AUTHORIZATION_INVALID',
      `write_authorization must be one of: ${VALID_WRITE_AUTHORIZATION.join(', ')}. Got: "${value}".`,
      { write_authorization: value, allowed: VALID_WRITE_AUTHORIZATION }
    );
  }
  if (value === 'legacy-unspecified' && !allowLegacy) {
    throw new StudyCatchError(
      'CAPTURE_WRITE_AUTHORIZATION_INVALID',
      'write_authorization "legacy-unspecified" is reserved for legacy in-memory reads and cannot be used for new writes.',
      { write_authorization: value }
    );
  }
  return value;
}

// Returns { record, defaulted } where defaulted indicates whether the
// write_authorization value was supplied by the system rather than the caller.
// Only user / external-extracted producers receive a default; agent-* producers
// intentionally receive no default so cross-validation can raise a hard error.
function applyWriteAuthorizationDefaults(record) {
  if (record.write_authorization) {
    // Caller provided a value; validate against the strict (no legacy) rules.
    return { record: { ...record, write_authorization: validateWriteAuthorization(record.write_authorization) }, defaulted: false };
  }
  const producer = record.producer;
  if (producer && WRITE_AUTHORIZATION_DEFAULT_PRODUCERS.includes(producer)) {
    return { record: { ...record, write_authorization: 'direct-user-request' }, defaulted: true };
  }
  return { record, defaulted: false };
}

// Validates derived_from_refs: must be a non-empty array of non-empty strings.
// Each entry must use one of the DERIVED_FROM_REF_PREFIXES (e.g. "capture:cap-123").
function validateDerivedFromRefs(refs) {
  if (refs === undefined || refs === null) {
    return refs;
  }
  if (!Array.isArray(refs)) {
    throw new StudyCatchError(
      'CAPTURE_DERIVED_FROM_REFS_INVALID',
      'derived_from_refs must be an array of non-empty strings.',
      { derived_from_refs: refs }
    );
  }
  for (const ref of refs) {
    if (typeof ref !== 'string' || ref.trim() === '') {
      throw new StudyCatchError(
        'CAPTURE_DERIVED_FROM_REFS_INVALID',
        'derived_from_refs entries must be non-empty strings.',
        { derived_from_refs: refs }
      );
    }
    const colon = ref.indexOf(':');
    if (colon <= 0) {
      throw new StudyCatchError(
        'CAPTURE_DERIVED_FROM_REFS_INVALID',
        `derived_from_refs entries must use the "<type>:<id>" format (e.g. "capture:cap-123"). Got: "${ref}".`,
        { derived_from_refs: refs }
      );
    }
    const prefix = ref.slice(0, colon);
    if (!DERIVED_FROM_REF_PREFIXES.includes(prefix)) {
      throw new StudyCatchError(
        'CAPTURE_DERIVED_FROM_REFS_INVALID',
        `derived_from_refs prefix must be one of: ${DERIVED_FROM_REF_PREFIXES.join(', ')}. Got: "${ref}".`,
        { derived_from_refs: refs }
      );
    }
  }
  return refs;
}

// Cross-validate write_authorization against producer. Throws on hard errors.
// Rules:
// - agent-faithful / agent-original: write_authorization MUST be present
//   (CAPTURE_WRITE_AUTHORIZATION_REQUIRED if missing)
// - agent-derived: write_authorization MUST be present AND derived_from_refs
//   must have at least one non-empty entry
//   (CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS if missing)
function validateWriteAuthorizationCrossFields(record) {
  const producer = record.producer;
  if (!producer) return record;

  if (!WRITE_AUTHORIZATION_REQUIRED_PRODUCERS.includes(producer)) {
    return record;
  }

  if (!record.write_authorization) {
    throw new StudyCatchError(
      'CAPTURE_WRITE_AUTHORIZATION_REQUIRED',
      `producer "${producer}" requires explicit write_authorization.`,
      { producer }
    );
  }

  if (producer === 'agent-derived') {
    const refs = record.derived_from_refs;
    if (!Array.isArray(refs) || refs.length === 0) {
      throw new StudyCatchError(
        'CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS',
        'producer "agent-derived" requires at least one non-empty entry in derived_from_refs.',
        { producer }
      );
    }
    validateDerivedFromRefs(refs);
  }

  return record;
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

export {
  VALID_INPUT_TYPES,
  RESERVED_INPUT_TYPES,
  VALID_PRODUCER,
  PRODUCER_DEFAULTS,
  PRODUCER_FIDELITY_CONSTRAINT,
  VALID_WRITE_AUTHORIZATION,
  WRITE_AUTHORIZATION_DEFAULT_PRODUCERS,
  WRITE_AUTHORIZATION_REQUIRED_PRODUCERS,
  DERIVED_FROM_REF_PREFIXES,
  validateWriteAuthorization,
  applyWriteAuthorizationDefaults,
  validateDerivedFromRefs,
  validateWriteAuthorizationCrossFields
};
