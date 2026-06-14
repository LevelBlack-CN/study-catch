import { join, basename } from 'node:path';
import { mkdirSync, existsSync, readdirSync, readFileSync, lstatSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateTimestampedId } from '../lib/id-generator.mjs';
import { nowISO, optionalString as optStr } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId } from '../topic/active-topic-state.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { atomicCopyFile } from '../lib/atomic-copy.mjs';
import {
  resolveMaterialTypeFromExt,
  resolveExtFromFilename,
  assertMaterialTypeCompatible,
  validateMaterialType,
  extractionStrategyFor,
  buildMaterialBody,
  validateExtractionStatus,
  validateReviewStatus,
  validateVisibility,
  VALID_EXTRACTION_STATUS
} from './material-body.mjs';

function fileSha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function isSymlink(filePath) {
  try {
    return lstatSync(filePath).isSymbolicLink();
  } catch {
    return false;
  }
}

function resolveTopicForMaterial(dataRoot, input, { topicsDirName = 'topics' } = {}) {
  if (input.topic_id && input.topic_id !== '_unrouted') {
    getTopic(dataRoot, input.topic_id, { topicsDirName });
    return { topicId: input.topic_id, routed: true };
  }
  if (input.topic_id === '_unrouted') {
    return { topicId: '_unrouted', routed: false };
  }
  const activeId = readActiveTopicId(dataRoot);
  if (activeId) {
    getTopic(dataRoot, activeId, { topicsDirName });
    return { topicId: activeId, routed: true };
  }
  return { topicId: '_unrouted', routed: false };
}

function materialsBaseDir(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  if (topicId === '_unrouted') {
    return join(dataRoot, '_unrouted', 'materials');
  }
  return join(dataRoot, topicsDirName, topicId, 'materials');
}

function originalsDir(dataRoot, topicId, opts) {
  return join(materialsBaseDir(dataRoot, topicId, opts), 'originals');
}

function recordsDir(dataRoot, topicId, opts) {
  return join(materialsBaseDir(dataRoot, topicId, opts), 'records');
}

function extractedDir(dataRoot, topicId, opts) {
  return join(materialsBaseDir(dataRoot, topicId, opts), 'extracted');
}

function relativeMaterialRef(topicId, materialId, ext, { topicsDirName = 'topics' } = {}) {
  if (topicId === '_unrouted') {
    return `_unrouted/materials/originals/${materialId}${ext}`;
  }
  return `${topicsDirName}/${topicId}/materials/originals/${materialId}${ext}`;
}

function relativeExtractedRef(topicId, materialId, { topicsDirName = 'topics' } = {}) {
  if (topicId === '_unrouted') {
    return `_unrouted/materials/extracted/${materialId}.md`;
  }
  return `${topicsDirName}/${topicId}/materials/extracted/${materialId}.md`;
}

function performNativeExtraction(sourcePath, materialType) {
  if (materialType !== 'markdown' && materialType !== 'txt') return null;
  return readFileSync(sourcePath, 'utf8');
}

export function importMaterial(arg1, arg2, arg3, arg4) {
  let dataRoot, draft, options, now;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    draft = arg1.draft;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
    now = arg1.now;
  } else {
    dataRoot = arg1;
    draft = arg2;
    const opts = (typeof arg3 === 'object' && arg3 !== null && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
    now = arg4;
  }

  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    throw new StudyCatchError('MATERIAL_IMPORT_DRAFT_REQUIRED', 'Material import payload is required.', { reason: 'import-payload-missing' });
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const timestamp = now ?? nowISO();

  const sourcePath = optStr(draft, 'source_file_path');
  if (!sourcePath || sourcePath.trim() === '') {
    throw new StudyCatchError('COPY_SOURCE_NOT_FOUND', 'Original material source is required.', { reason: 'source-reference-missing' });
  }

  if (!existsSync(sourcePath)) {
    throw new StudyCatchError('COPY_SOURCE_NOT_FOUND', 'Original material source was not found.', { reason: 'source-not-found' });
  }

  if (isSymlink(sourcePath)) {
    throw new StudyCatchError('MATERIAL_SOURCE_SYMLINK_FORBIDDEN', 'Symlink sources are not allowed for material import.', { reason: 'source-is-symlink' });
  }

  const sourceFilename = basename(sourcePath);
  const inferredType = resolveMaterialTypeFromExt(sourceFilename);
  if (!inferredType) {
    throw new StudyCatchError('MATERIAL_FILE_TYPE_UNSUPPORTED', 'The file type is not supported for material import.', { reason: 'unsupported-extension' });
  }

  const declaredType = optStr(draft, 'material_type');
  if (declaredType) {
    validateMaterialType(declaredType);
    assertMaterialTypeCompatible(declaredType, inferredType);
  }
  const materialType = declaredType ?? inferredType;

  const ext = resolveExtFromFilename(sourceFilename) || defaultExtForType(materialType);
  const { topicId, routed } = resolveTopicForMaterial(dataRoot, draft, { topicsDirName });

  const materialId = generateTimestampedId('mat');
  const originalName = `${materialId}${ext}`;

  mkdirSync(originalsDir(dataRoot, topicId, { topicsDirName }), { recursive: true });
  mkdirSync(recordsDir(dataRoot, topicId, { topicsDirName }), { recursive: true });
  mkdirSync(extractedDir(dataRoot, topicId, { topicsDirName }), { recursive: true });

  const destOriginalPath = join(originalsDir(dataRoot, topicId, { topicsDirName }), originalName);
  atomicCopyFile(sourcePath, destOriginalPath, { allowedRoot, errorCode: 'MATERIAL_ORIGINAL_COPY_ERROR' });

  const sourceSha = fileSha256(sourcePath);
  const savedSha = fileSha256(destOriginalPath);
  if (sourceSha !== savedSha) {
    throw new StudyCatchError('MATERIAL_SHA256_MISMATCH', 'SHA-256 integrity verification failed after copy.', { reason: 'sha256-mismatch' });
  }

  const originalRef = relativeMaterialRef(topicId, materialId, ext, { topicsDirName });

  const strategy = extractionStrategyFor(materialType);
  let extractionStatus = 'pending';
  let extractedRef = null;

  if (strategy === 'native') {
    const extractedText = performNativeExtraction(destOriginalPath, materialType);
    if (extractedText !== null) {
      const extractedPath = join(extractedDir(dataRoot, topicId, { topicsDirName }), `${materialId}.md`);
      writeFileSync(extractedPath, extractedText, 'utf8');
      extractedRef = relativeExtractedRef(topicId, materialId, { topicsDirName });
      extractionStatus = 'extracted';
    }
  }

  const visibility = validateVisibility(optStr(draft, 'visibility') ?? 'local');
  const reviewStatus = validateReviewStatus(optStr(draft, 'review_status') ?? 'not-required');

  const record = {
    object_type: 'material',
    schema_version: 1,
    material_id: materialId,
    topic_id: routed ? topicId : null,
    source: optStr(draft, 'source') ?? 'desktop-cli',
    material_type: materialType,
    original_filename: sourceFilename,
    original_ref: originalRef,
    sha256: savedSha,
    extraction_status: validateExtractionStatus(extractionStatus),
    extracted_ref: extractedRef,
    review_status: reviewStatus,
    visibility,
    imported_at: timestamp,
    updated_at: timestamp
  };

  const recordPath = join(recordsDir(dataRoot, topicId, { topicsDirName }), `${materialId}.md`);
  const body = buildMaterialBody(optStr(draft, 'description'));
  writeCanonicalMarkdown(recordPath, record, body, { allowedRoot, errorCode: 'MATERIAL_RECORD_WRITE_ERROR' });

  return record;
}

function defaultExtForType(materialType) {
  if (materialType === 'pdf') return '.pdf';
  if (materialType === 'markdown') return '.md';
  if (materialType === 'txt') return '.txt';
  return '.img';
}

function collectMaterialRecords(dir) {
  const records = [];
  if (!existsSync(dir)) return records;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    if (!entry.name.endsWith('.md')) continue;
    try {
      const { frontmatter } = readCanonicalMarkdown(join(dir, entry.name));
      if (frontmatter && frontmatter.object_type === 'material') {
        records.push(frontmatter);
      }
    } catch {}
  }
  return records;
}

export function listMaterials(arg1, arg2, arg3) {
  const useWrapper = arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot;
  let dataRoot, topicId, unrouted, topicsDirName;

  if (useWrapper) {
    dataRoot = arg1.dataRoot;
    topicId = arg1.topicId;
    unrouted = arg1.unrouted === true;
    const workspacePaths = arg1.workspacePaths ?? {};
    topicsDirName = workspacePaths.topicsDirName ?? 'topics';
  } else {
    dataRoot = arg1;
    topicId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    unrouted = false;
    topicsDirName = opts.topicsDirName ?? 'topics';
  }

  // SC-6B2E3-002: Scope Guard — must run BEFORE _unrouted normalization.
  // Any caller-supplied topic_id (including the "_unrouted" sentinel string)
  // combined with unrouted=true is a scope conflict.
  const callerPassedTopicId = typeof topicId === 'string' && topicId.trim() !== '';
  if (callerPassedTopicId && unrouted) {
    throw new StudyCatchError('MATERIAL_LIST_SCOPE_CONFLICT', 'Cannot combine --unrouted with an explicit topic_id for material list.', { topic_id: topicId });
  }

  // Positional backward compatibility: listMaterials(dataRoot, '_unrouted') still resolves to _unrouted scope.
  if (topicId === '_unrouted') {
    unrouted = true;
    topicId = undefined;
  }

  const hasExplicitTopic = typeof topicId === 'string' && topicId.trim() !== '';

  let effectiveTopicId;
  if (unrouted) {
    effectiveTopicId = '_unrouted';
  } else if (hasExplicitTopic) {
    effectiveTopicId = topicId;
  } else {
    const activeId = readActiveTopicId(dataRoot);
    if (!activeId) {
      throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
    }
    effectiveTopicId = activeId;
  }

  const items = effectiveTopicId === '_unrouted'
    ? collectMaterialRecords(recordsDir(dataRoot, '_unrouted', { topicsDirName }))
    : (getTopic(dataRoot, effectiveTopicId, { topicsDirName }), collectMaterialRecords(recordsDir(dataRoot, effectiveTopicId, { topicsDirName })));

  if (useWrapper) {
    return { topic_id: effectiveTopicId, items };
  }
  return items;
}

export function getMaterial(dataRoot, materialId, { topicsDirName = 'topics' } = {}) {
  const found = findMaterialRecordFile(dataRoot, materialId, { topicsDirName });
  if (!found) {
    throw new StudyCatchError('MATERIAL_NOT_FOUND', `Material not found: ${materialId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(found);
  return frontmatter;
}

export function findMaterialRecordFile(dataRoot, materialId, { topicsDirName = 'topics' } = {}) {
  const unroutedRecords = recordsDir(dataRoot, '_unrouted', { topicsDirName });
  const unroutedCandidate = join(unroutedRecords, `${materialId}.md`);
  if (existsSync(unroutedCandidate)) return unroutedCandidate;

  const topicsRoot = join(dataRoot, topicsDirName);
  if (existsSync(topicsRoot)) {
    const topicEntries = readdirSync(topicsRoot, { withFileTypes: true });
    for (const entry of topicEntries) {
      if (!entry.isDirectory()) continue;
      const candidate = join(topicsRoot, entry.name, 'materials', 'records', `${materialId}.md`);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}
