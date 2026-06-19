import { join, basename, relative } from 'node:path';
import { mkdirSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateCaptureId } from '../lib/id-generator.mjs';
import { nowISO, requireString, optionalEnum, optionalArray, optionalString as optStr } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId } from '../topic/active-topic-state.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { validateInputType, applyInputTypeDefaults, buildCaptureBody, validateProducer, applyProducerDefaults, validateProducerCrossFields, applyWriteAuthorizationDefaults, validateWriteAuthorizationCrossFields, validateDerivedFromRefs, PRODUCER_DEFAULTS } from './capture-body.mjs';
import { atomicCopyFile } from '../lib/atomic-copy.mjs';

const ALLOWED_IMAGE_EXTS = Object.freeze(['.jpg', '.jpeg', '.png', '.webp', '.heic']);

function fileSha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function extractAllowedExt(sourcePath) {
  const lastDot = sourcePath.lastIndexOf('.');
  if (lastDot === -1) return '.jpg';
  const ext = sourcePath.slice(lastDot).toLowerCase();
  if (ALLOWED_IMAGE_EXTS.includes(ext)) return ext;
  return '.jpg';
}

const VALID_ROUTING_METHOD = Object.freeze(['explicit-topic', 'active-topic', 'one-time-override', 'agent-suggested', 'unrouted']);
const VALID_ROUTING_CONFIDENCE = Object.freeze(['high', 'medium', 'low']);
const VALID_REVIEW_STATUS = Object.freeze(['not-required', 'needs-review', 'confirmed', 'corrected', 'rejected']);
const VALID_STATUS = Object.freeze(['raw', 'active', 'archived']);
const VALID_CONTENT_TYPE = Object.freeze(['observation', 'hypothesis', 'question', 'material', 'quote', 'practice', 'reflection', 'idea']);
const VALID_VISIBILITY = Object.freeze(['private', 'local', 'shareable']);
const VALID_SOURCE_FIDELITY = Object.freeze(['text-original', 'transcript-only', 'original-preserved', 'extracted-text-only', 'file-original-preserved', 'transformed', 'generated']);

function captureDir(dataRoot, topicId, captureId, { topicsDirName = 'topics' } = {}) {
  const datePart = captureId.slice(4, 12);
  const year = datePart.slice(0, 4);
  const month = datePart.slice(4, 6);
  if (topicId === '_unrouted') {
    return join(dataRoot, '_unrouted', 'captures');
  }
  return join(dataRoot, topicsDirName, topicId, 'captures', year, month);
}

function resolveTopicId(dataRoot, input, { topicsDirName = 'topics' } = {}) {
  if (input.topic_id && input.topic_id !== '_unrouted') {
    getTopic(dataRoot, input.topic_id, { topicsDirName });
    return { topicId: input.topic_id, routingMethod: 'explicit-topic', routingConfidence: 'high' };
  }

  if (input.topic_id === '_unrouted') {
    return { topicId: '_unrouted', routingMethod: 'unrouted', routingConfidence: 'low' };
  }

  if (input.routing_override) {
    getTopic(dataRoot, input.routing_override, { topicsDirName });
    return { topicId: input.routing_override, routingMethod: 'one-time-override', routingConfidence: 'high' };
  }

  const activeId = readActiveTopicId(dataRoot);
  if (activeId) {
    return { topicId: activeId, routingMethod: 'active-topic', routingConfidence: 'high' };
  }

  return { topicId: '_unrouted', routingMethod: 'unrouted', routingConfidence: 'low' };
}

export function addCapture(dataRoot, input, { topicsDirName = 'topics', allowedRoot } = {}) {
  const inputType = validateInputType(input.input_type);
  const content = requireString(input, 'content', 'CAPTURE_CONTENT_REQUIRED');
  const now = nowISO();
  const captureId = generateCaptureId();

  const { topicId, routingMethod, routingConfidence } = resolveTopicId(dataRoot, input, { topicsDirName });

  // Validate producer if explicitly provided. applyProducerDefaults below fills
  // the legacy default for captures written through the CLI without --producer.
  const explicitProducer = optStr(input, 'producer');
  if (explicitProducer) {
    validateProducer(explicitProducer);
  }

  // Snapshot the caller-declared review_status BEFORE defaults are applied.
  // We need this to distinguish an explicit `not-required` (which, if later
  // coerced by an agent-* producer, must emit a CAPTURE_REVIEW_STATUS_COERCED
  // warning) from a system-defaulted `not-required` (which is silent).
  const explicitReviewStatus = optStr(input, 'review_status');
  const explicitWriteAuthorization = optStr(input, 'write_authorization');

  let record = {
    capture_id: captureId,
    captured_at: now,
    topic_id: topicId,
    source: optStr(input, 'source') ?? 'desktop',
    input_type: inputType,
    producer: explicitProducer ?? null,
    routing_method: routingMethod,
    routing_confidence: routingConfidence,
    attachment_refs: optionalArray(input, 'attachment_refs'),
    source_fidelity: optStr(input, 'source_fidelity'),
    review_status: optStr(input, 'review_status'),
    write_authorization: explicitWriteAuthorization,
    derived_from_refs: optionalArray(input, 'derived_from_refs'),
    status: 'raw',
    content,
    original_extracted_text: optStr(input, 'original_extracted_text'),
    corrected_text: null,
    user_tags: optionalArray(input, 'user_tags'),
    agent_suggested_tags: optionalArray(input, 'agent_suggested_tags'),
    system_tags: topicId === '_unrouted' ? ['pending-routing'] : optionalArray(input, 'system_tags'),
    relationship_tags: optionalArray(input, 'relationship_tags'),
    content_type: optionalEnum(input, 'content_type', VALID_CONTENT_TYPE, 'CAPTURE_CONTENT_TYPE_INVALID') ?? 'observation',
    visibility: optionalEnum(input, 'visibility', VALID_VISIBILITY, 'CAPTURE_VISIBILITY_INVALID') ?? 'private',
    digest_refs: []
  };

  record = applyInputTypeDefaults(record);

  if (input.source_fidelity) {
    record.source_fidelity = optionalEnum(input, 'source_fidelity', VALID_SOURCE_FIDELITY, 'CAPTURE_SOURCE_FIDELITY_INVALID');
  }
  if (input.review_status) {
    record.review_status = optionalEnum(input, 'review_status', VALID_REVIEW_STATUS, 'CAPTURE_REVIEW_STATUS_INVALID');
  }

  // Apply producer defaults after input_type defaults so that explicit
  // producer values are honored, but missing producer gets the legacy default
  // per input_type. Track whether we defaulted so the CLI can emit a
  // non-blocking compatibility warning.
  const producerResult = applyProducerDefaults(record);
  record = producerResult.record;
  const producerDefaulted = producerResult.defaulted;

  // Cross-validate producer against source_fidelity and review_status. For
  // agent-* producers this also overrides review_status 'not-required' to
  // 'needs-review' so agent-generated content is always flagged for review.
  record = validateProducerCrossFields(record);

  // Detect explicit-input coercion: caller passed `review_status: not-required`,
  // producer is agent-*, and the cross-validator changed it to `needs-review`.
  // When this happens we surface CAPTURE_REVIEW_STATUS_COERCED so the override
  // is observable. System-defaulted `not-required` (caller did not pass it)
  // never triggers this warning.
  const isAgentProducer = record.producer === 'agent-faithful'
    || record.producer === 'agent-derived'
    || record.producer === 'agent-original';
  const reviewStatusCoerced = isAgentProducer
    && explicitReviewStatus === 'not-required'
    && record.review_status === 'needs-review';

  // Apply write_authorization defaults: user / external-extracted producers
  // receive a `direct-user-request` default; agent-* producers receive no
  // default so cross-validation can raise CAPTURE_WRITE_AUTHORIZATION_REQUIRED.
  const writeAuthResult = applyWriteAuthorizationDefaults(record);
  record = writeAuthResult.record;
  const writeAuthDefaulted = writeAuthResult.defaulted;

  // Validate derived_from_refs shape (if provided) BEFORE the cross-field
  // authorization check, so malformed refs surface a hard error early and we
  // never create a Capture file or consume a Capture ID for invalid input.
  if (record.derived_from_refs !== undefined && record.derived_from_refs !== null) {
    validateDerivedFromRefs(record.derived_from_refs);
  }

  // Cross-validate write_authorization against producer. Throws hard errors
  // (CAPTURE_WRITE_AUTHORIZATION_REQUIRED / CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS)
  // BEFORE any filesystem mutation, guaranteeing no partial files or wasted IDs.
  record = validateWriteAuthorizationCrossFields(record);

  const dir = captureDir(dataRoot, topicId, captureId, { topicsDirName });
  mkdirSync(dir, { recursive: true });

  const filePath = join(dir, `${captureId}.md`);
  const body = buildCaptureBody(content, record.original_extracted_text);
  writeCanonicalMarkdown(filePath, record, body, { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'CAPTURE_WRITE_ERROR' });

  record.__producer_defaulted = producerDefaulted;
  record.__review_status_coerced = reviewStatusCoerced;
  record.__write_auth_defaulted = writeAuthDefaulted;
  return record;
}

// Build the non-blocking warnings array for a `capture add` result. Exported
// so tests can verify the array structure (including the case where multiple
// warnings apply) without invoking the full CLI subprocess.
export function buildCaptureAddWarnings({ producerDefaulted, reviewStatusCoerced, writeAuthDefaulted, producer, writeAuthorization } = {}) {
  const warnings = [];
  if (producerDefaulted) {
    warnings.push({
      code: 'CAPTURE_PRODUCER_DEFAULTED',
      message: 'producer was not specified; defaulting based on input_type. Hosts that route AI-generated content must pass --producer explicitly to preserve provenance.'
    });
  }
  if (writeAuthDefaulted) {
    warnings.push({
      code: 'CAPTURE_WRITE_AUTHORIZATION_DEFAULTED',
      message: 'write_authorization was not specified; defaulting to "direct-user-request". Hosts that route user-initiated natural-language requests should still pass --write-authorization explicitly so that the capture record carries an explicit provenance signal.',
      details: {
        defaulted_to: 'direct-user-request',
        producer: producer ?? null
      }
    });
  }
  if (reviewStatusCoerced) {
    warnings.push({
      code: 'CAPTURE_REVIEW_STATUS_COERCED',
      message: 'review_status "not-required" was overridden to "needs-review" because AI-produced content requires review.',
      details: {
        original: 'not-required',
        final: 'needs-review',
        producer: producer ?? null,
        reason: 'AI-produced content requires review'
      }
    });
  }
  return warnings;
}

function resolveSourceFilePath(input) {
  const canonical = input.source_file_path;
  const legacy = input.photo_path;

  if (canonical && legacy && canonical !== legacy) {
    throw new StudyCatchError('CAPTURE_SOURCE_FILE_PATH_CONFLICT', 'Conflicting original image sources were provided.', { input_type: 'handwritten-photo', reason: 'source-reference-conflict' });
  }

  const resolved = canonical ?? legacy;
  if (!resolved || typeof resolved !== 'string' || resolved.trim() === '') {
    throw new StudyCatchError('CAPTURE_SOURCE_FILE_PATH_REQUIRED', 'Original image source is required.', { input_type: 'handwritten-photo', reason: 'source-reference-missing' });
  }
  return resolved;
}

function resolveOcrText(input) {
  const canonical = input.original_extracted_text;
  const legacy = input.content;
  const canonicalPresent = typeof canonical === 'string' && canonical.trim() !== '';
  const legacyPresent = typeof legacy === 'string' && legacy.trim() !== '';

  if (canonicalPresent && legacyPresent && canonical.trim() !== legacy.trim()) {
    throw new StudyCatchError('CAPTURE_HANDWRITTEN_TEXT_CONFLICT', 'Conflicting handwritten text values were provided.', { input_type: 'handwritten-photo', reason: 'ocr-text-conflict' });
  }

  if (canonicalPresent) return canonical.trim();
  if (legacyPresent) return legacy.trim();

  throw new StudyCatchError('CAPTURE_ORIGINAL_EXTRACTED_TEXT_REQUIRED', 'Extracted handwritten text is required.', { input_type: 'handwritten-photo', reason: 'ocr-text-missing' });
}

function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeImportHandwrittenPhotoArgs(argCount, arg1, arg2, arg3, arg4) {
  if (argCount === 1 && isPlainRecord(arg1)) {
    if (!isPlainRecord(arg1.draft)) {
      throw new StudyCatchError('CAPTURE_IMPORT_DRAFT_REQUIRED', 'Capture import payload is required.', { reason: 'import-payload-missing' });
    }
    return {
      dataRoot: arg1.dataRoot,
      draft: arg1.draft,
      options: arg1.workspacePaths || {},
      now: arg1.now
    };
  }

  if (argCount === 4) {
    return {
      dataRoot: arg1,
      draft: arg3,
      options: arg2 || {},
      now: arg4
    };
  }

  return {
    dataRoot: arg1,
    draft: arg2,
    options: arg3 || {},
    now: arg4
  };
}

export function importHandwrittenPhoto(arg1, arg2, arg3, arg4) {
  const { dataRoot, draft, options } = normalizeImportHandwrittenPhotoArgs(arguments.length, arg1, arg2, arg3, arg4);
  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot;

  const sourcePath = resolveSourceFilePath(draft);

  if (!existsSync(sourcePath)) {
    throw new StudyCatchError('COPY_SOURCE_NOT_FOUND', 'Original image source was not found.', { input_type: 'handwritten-photo', reason: 'source-not-found' });
  }

  const normalizedOcrText = resolveOcrText(draft);

  const merged = {
    ...draft,
    input_type: 'handwritten-photo',
    content: normalizedOcrText,
    original_extracted_text: normalizedOcrText,
    system_tags: ['pending-review']
  };
  delete merged.source_file_path;
  delete merged.photo_path;

  const record = addCapture(dataRoot, merged, { topicsDirName, allowedRoot });

  const ext = extractAllowedExt(sourcePath);
  const destName = `${record.capture_id}${ext}`;

  let attachDir;
  if (record.topic_id === '_unrouted') {
    attachDir = join(dataRoot, '_unrouted', 'attachments');
  } else {
    attachDir = join(dataRoot, topicsDirName, record.topic_id, 'attachments');
  }
  const destPath = join(attachDir, destName);

  atomicCopyFile(sourcePath, destPath, { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'CAPTURE_PHOTO_COPY_ERROR' });

  const relativePath = record.topic_id === '_unrouted'
    ? `_unrouted/attachments/${destName}`
    : `${topicsDirName}/${record.topic_id}/attachments/${destName}`;

  const capDir = captureDir(dataRoot, record.topic_id, record.capture_id, { topicsDirName });
  record.attachment_refs = [relativePath];
  const { frontmatter, body } = readCanonicalMarkdown(join(capDir, `${record.capture_id}.md`));
  frontmatter.attachment_refs = [relativePath];
  writeCanonicalMarkdown(join(capDir, `${record.capture_id}.md`), frontmatter, body, { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'CAPTURE_WRITE_ERROR' });

  return frontmatter;
}

export { fileSha256 };

export function projectImportReport(capture) {
  return {
    status: 'CAPTURE_IMPORTED',
    capture_id: capture.capture_id,
    topic_id: capture.topic_id,
    input_type: capture.input_type,
    producer: resolveLegacyProducer(capture),
    write_authorization: resolveLegacyWriteAuthorization(capture),
    review_status: capture.review_status,
    source_fidelity: capture.source_fidelity,
    attachment_refs: capture.attachment_refs,
    captured_at: capture.captured_at,
    routing_method: capture.routing_method,
    routing_confidence: capture.routing_confidence,
    content_type: capture.content_type,
    visibility: capture.visibility
  };
}

// Legacy captures written before v0.1.1 do not carry the producer field. When
// surfacing them in-memory we resolve a default so downstream consumers always
// see a non-null producer. We never rewrite the on-disk record.
function resolveLegacyProducer(capture) {
  if (capture.producer) return capture.producer;
  return PRODUCER_DEFAULTS[capture.input_type] ?? 'user';
}

// Legacy captures written before v0.1.1 do not carry write_authorization.
// Surface them as `legacy-unspecified` in-memory only; never persist.
function resolveLegacyWriteAuthorization(capture) {
  return capture.write_authorization ?? 'legacy-unspecified';
}

export function projectCorrectionReport(statusLabel, correction, capture) {
  return {
    status: statusLabel,
    capture_id: capture.capture_id,
    topic_id: capture.topic_id,
    input_type: capture.input_type,
    review_status: capture.review_status,
    captured_at: capture.captured_at,
    correction_id: correction.correction_id
  };
}

export function resolveCaptureTarget(dataRootOrOpts, captureIdOrOpts, opts = {}) {
  let dataRoot, captureId, latestHandwritten, topicId, topicsDirName, allowedRoot;

  if (dataRootOrOpts !== null && typeof dataRootOrOpts === 'object' && !Array.isArray(dataRootOrOpts) && dataRootOrOpts.dataRoot) {
    const w = dataRootOrOpts;
    dataRoot = w.dataRoot;
    captureId = w.captureId;
    latestHandwritten = w.latestHandwritten ?? false;
    topicId = w.topicId;
    topicsDirName = w.topicsDirName ?? 'topics';
    allowedRoot = w.allowedRoot;
  } else if (captureIdOrOpts !== null && typeof captureIdOrOpts === 'object' && !Array.isArray(captureIdOrOpts)) {
    dataRoot = dataRootOrOpts;
    const w = captureIdOrOpts;
    captureId = w.captureId;
    latestHandwritten = w.latestHandwritten ?? false;
    topicId = w.topicId;
    topicsDirName = w.topicsDirName ?? 'topics';
    allowedRoot = w.allowedRoot;
  } else {
    dataRoot = dataRootOrOpts;
    captureId = captureIdOrOpts;
    latestHandwritten = opts.latestHandwritten ?? false;
    topicId = opts.topicId;
    topicsDirName = opts.topicsDirName ?? 'topics';
    allowedRoot = opts.allowedRoot;
  }

  if (captureId && latestHandwritten) {
    throw new StudyCatchError('CAPTURE_TARGET_CONFLICT', 'Cannot specify both a capture ID and the latest handwritten selector.', {});
  }

  if (!captureId && !latestHandwritten) {
    throw new StudyCatchError('CAPTURE_TARGET_REQUIRED', 'A capture ID or the latest handwritten selector is required.', {});
  }

  if (latestHandwritten) {
    return resolveLatestHandwritten(dataRoot, topicId, { topicsDirName });
  }

  return getCapture(dataRoot, captureId, { topicsDirName });
}

function resolveLatestHandwritten(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  let effectiveTopicId = topicId;
  if (!effectiveTopicId) {
    effectiveTopicId = readActiveTopicId(dataRoot);
    if (!effectiveTopicId) {
      throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
    }
  }

  if (effectiveTopicId !== '_unrouted') {
    getTopic(dataRoot, effectiveTopicId, { topicsDirName });
  }

  const allCaptures = listCaptures(dataRoot, effectiveTopicId, { topicsDirName });
  const pending = allCaptures.filter(c =>
    c.input_type === 'handwritten-photo' && c.review_status === 'needs-review'
  );

  if (pending.length === 0) {
    throw new StudyCatchError('PENDING_HANDWRITTEN_CAPTURE_NOT_FOUND', 'No pending handwritten captures found.', {});
  }

  const latestTime = pending.reduce((max, c) => {
    const t = c.captured_at ?? '';
    return t > max ? t : max;
  }, '');

  const latest = pending.filter(c => c.captured_at === latestTime);

  if (latest.length > 1) {
    throw new StudyCatchError('LATEST_CAPTURE_AMBIGUOUS', 'Multiple pending handwritten captures share the latest timestamp.', {});
  }

  return latest[0];
}

export function listCaptures(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  if (topicId === '_unrouted') {
    return listUnroutedCaptures(dataRoot);
  }

  getTopic(dataRoot, topicId, { topicsDirName });
  const topicCaptures = join(dataRoot, topicsDirName, topicId, 'captures');
  if (!existsSync(topicCaptures)) return [];

  return collectCapturesRecursive(topicCaptures);
}

function listUnroutedCaptures(dataRoot) {
  const dir = join(dataRoot, '_unrouted', 'captures');
  if (!existsSync(dir)) return [];
  return collectCapturesRecursive(dir);
}

function collectCapturesRecursive(dir) {
  const captures = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      captures.push(...collectCapturesRecursive(join(dir, entry.name)));
    } else if (entry.name.endsWith('.md')) {
      try {
        const { frontmatter } = readCanonicalMarkdown(join(dir, entry.name));
        captures.push(applyLegacyReadDefaults(frontmatter));
      } catch {}
    }
  }
  return captures;
}

function withLegacyProducer(frontmatter) {
  if (frontmatter.producer) return frontmatter;
  return { ...frontmatter, producer: resolveLegacyProducer(frontmatter) };
}

// Legacy captures written before v0.1.1 do not carry write_authorization. We
// surface them in-memory with write_authorization: legacy-unspecified so
// consumers always see a non-null value. We NEVER persist this default on disk
// and NEVER accept `legacy-unspecified` for new writes (the strict
// validateWriteAuthorization rejects it without allowLegacy: true).
function withLegacyWriteAuthorization(frontmatter) {
  if (frontmatter.write_authorization) return frontmatter;
  return { ...frontmatter, write_authorization: 'legacy-unspecified' };
}

function applyLegacyReadDefaults(frontmatter) {
  return withLegacyWriteAuthorization(withLegacyProducer(frontmatter));
}

export function getCapture(dataRoot, captureId, { topicsDirName = 'topics' } = {}) {
  const found = findCaptureFile(dataRoot, captureId, { topicsDirName });
  if (!found) {
    throw new StudyCatchError('CAPTURE_NOT_FOUND', `Capture not found: ${captureId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(found);
  return applyLegacyReadDefaults(frontmatter);
}

export function findCaptureFile(dataRoot, captureId, { topicsDirName = 'topics' } = {}) {
  const datePart = captureId.slice(4, 12);
  const year = datePart.slice(0, 4);
  const month = datePart.slice(4, 6);

  const unroutedPath = join(dataRoot, '_unrouted', 'captures', `${captureId}.md`);
  if (existsSync(unroutedPath)) return unroutedPath;

  const topicsRoot = join(dataRoot, topicsDirName);
  if (existsSync(topicsRoot)) {
    const topicEntries = readdirSync(topicsRoot, { withFileTypes: true });
    for (const entry of topicEntries) {
      if (!entry.isDirectory()) continue;
      const candidate = join(topicsRoot, entry.name, 'captures', year, month, `${captureId}.md`);
      if (existsSync(candidate)) return candidate;
    }
  }

  return null;
}

export function updateCaptureRecord(dataRoot, captureId, updates, { topicsDirName = 'topics', allowedRoot } = {}) {
  const filePath = findCaptureFile(dataRoot, captureId, { topicsDirName });
  if (!filePath) {
    throw new StudyCatchError('CAPTURE_NOT_FOUND', `Capture not found: ${captureId}`, {});
  }
  const { frontmatter, body } = readCanonicalMarkdown(filePath);
  const merged = { ...frontmatter, ...updates, capture_id: captureId };
  writeCanonicalMarkdown(filePath, merged, body, { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'CAPTURE_UPDATE_ERROR' });
  return merged;
}

export function listPendingReviewRecords(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  const all = listCaptures(dataRoot, topicId, { topicsDirName });
  return all.filter(c => c.review_status === 'needs-review');
}

export function listPendingReview(arg1, arg2, arg3) {
  let dataRoot, topicId, topicsDirName;

  if (arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    topicId = arg1.topicId;
    const workspacePaths = arg1.workspacePaths ?? {};
    topicsDirName = workspacePaths.topicsDirName ?? 'topics';
  } else {
    dataRoot = arg1;
    topicId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    topicsDirName = opts.topicsDirName ?? 'topics';
  }

  let effectiveTopicId = topicId;
  if (!effectiveTopicId || (typeof effectiveTopicId === 'string' && effectiveTopicId.trim() === '')) {
    effectiveTopicId = readActiveTopicId(dataRoot);
    if (!effectiveTopicId) {
      throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
    }
  }

  const records = listPendingReviewRecords(dataRoot, effectiveTopicId, { topicsDirName });
  return {
    topic_id: effectiveTopicId,
    items: records.map(projectCaptureSafeSummary)
  };
}

const PENDING_REVIEW_SAFE_FIELDS = Object.freeze(['capture_id', 'topic_id', 'input_type', 'producer', 'write_authorization', 'review_status', 'captured_at', 'source_fidelity']);

export function projectCaptureSafeSummary(capture) {
  const safe = {};
  for (const key of PENDING_REVIEW_SAFE_FIELDS) {
    if (capture[key] !== undefined) safe[key] = capture[key];
  }
  return safe;
}
