import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { atomicWriteUtf8 } from '../lib/atomic-write.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { renderDigestForOutput } from '../digest/digest-render.mjs';
import { findDigestFile } from '../digest/digest-runtime.mjs';
import { getInteraction, findInteractionFile } from '../feynman/feynman-runtime.mjs';
import {
  validateExportFormat,
  resolveExportOutPath,
  assertNoExistingFile
} from './export-body.mjs';
import { projectExportResult } from './export-report-projection.mjs';

const DEFAULT_TOPIC_EXPORT_DIR = 'reports/exports';
const TOPIC_LEVEL_EXPORT_DIR_NAME = 'exports';

function topicExportsDir(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return join(dataRoot, topicsDirName, topicId, TOPIC_LEVEL_EXPORT_DIR_NAME);
}

function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  let count = 0;
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) count++;
    }
  } catch {}
  return count;
}

function countTagsInTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return countFiles(join(dataRoot, topicsDirName, topicId, 'tags'));
}

function countDigestsInTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return countFiles(join(dataRoot, topicsDirName, topicId, 'digests'));
}

function countFeynmanInTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return countFiles(join(dataRoot, topicsDirName, topicId, 'feynman'));
}

function countCapturesInTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  const dir = join(dataRoot, topicsDirName, topicId, 'captures');
  return countRecursiveMarkdown(dir);
}

function countRecursiveMarkdown(dir) {
  if (!existsSync(dir)) return 0;
  let count = 0;
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        count += countRecursiveMarkdown(join(dir, entry.name));
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        count++;
      }
    }
  } catch {}
  return count;
}

function countMaterialsInTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return countFiles(join(dataRoot, topicsDirName, topicId, 'materials', 'records'));
}

export function exportTopicMarkdown(arg1, arg2, arg3) {
  let dataRoot, topicId, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    topicId = arg1.topicId;
    options = arg1;
  } else {
    dataRoot = arg1;
    topicId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  if (!topicId) {
    throw new StudyCatchError('EXPORT_TOPIC_ID_REQUIRED', '--topic-id is required for export topic.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;

  const topic = getTopic(dataRoot, topicId, { topicsDirName });

  const captureCount = countCapturesInTopic(dataRoot, topicId, { topicsDirName });
  const materialCount = countMaterialsInTopic(dataRoot, topicId, { topicsDirName });
  const tagCount = countTagsInTopic(dataRoot, topicId, { topicsDirName });
  const digestCount = countDigestsInTopic(dataRoot, topicId, { topicsDirName });
  const feynmanCount = countFeynmanInTopic(dataRoot, topicId, { topicsDirName });

  const body = renderTopicMarkdown({
    topic,
    counts: { captures: captureCount, materials: materialCount, tags: tagCount, digests: digestCount, feynman: feynmanCount },
    includePrivate: options.includePrivate === true || options.includePrivate === 'true'
  });

  const bytes = Buffer.byteLength(body, 'utf8');
  const defaultDir = topicExportsDir(dataRoot, topicId, { topicsDirName }).slice(dataRoot.length).replace(/^\/+/, '');
  const defaultFilename = `topic-${topicId}.md`;
  const { resolvedPath, relativePath } = resolveExportOutPath({
    dataRoot,
    topicId,
    defaultDir,
    requestedOutPath: options.outPath,
    defaultFilename
  });
  assertNoExistingFile(resolvedPath);

  atomicWriteUtf8(resolvedPath, body, { allowedRoot, errorCode: 'EXPORT_WRITE_ERROR' });

  return projectExportResult({
    status: 'TOPIC_EXPORTED',
    objectType: 'topic',
    objectId: topicId,
    format: 'markdown',
    relativePath,
    bytes,
    sections: { captures: captureCount, materials: materialCount, tags: tagCount, digests: digestCount, feynman: feynmanCount }
  });
}

function renderTopicMarkdown({ topic, counts, includePrivate }) {
  const lines = [];
  lines.push(`# ${topic.title ?? topic.topic_id}`, '');
  lines.push(`topic_id: ${topic.topic_id}`);
  lines.push(`status: ${topic.status ?? 'active'}`);
  lines.push(`visibility: ${topic.visibility ?? 'local'}`, '');

  if (topic.learning_purpose) {
    lines.push('## Learning Purpose', '');
    lines.push(topic.learning_purpose, '');
  }

  lines.push('## Summary', '');
  lines.push(`- captures: ${counts.captures}`);
  lines.push(`- materials: ${counts.materials}`);
  lines.push(`- tags: ${counts.tags}`);
  lines.push(`- digests: ${counts.digests}`);
  lines.push(`- feynman interactions: ${counts.feynman}`, '');

  if (includePrivate && Array.isArray(topic.plan_references) && topic.plan_references.length > 0) {
    lines.push('## Plan References (local private)', '');
    for (const ref of topic.plan_references) {
      const safePath = typeof ref.path === 'string' && !ref.path.startsWith('/') ? ref.path : '(redacted)';
      lines.push(`- ${ref.title ?? ref.reference_id} [${ref.reference_type ?? 'markdown'}]: ${safePath}`);
    }
    lines.push('');
  }

  return lines.join('\n') + '\n';
}

export function exportDigestMarkdown(arg1, arg2, arg3) {
  let dataRoot, digestId, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    digestId = arg1.digestId;
    options = arg1;
  } else {
    dataRoot = arg1;
    digestId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  if (!digestId) {
    throw new StudyCatchError('EXPORT_DIGEST_ID_REQUIRED', '--digest-id is required for export digest.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;

  const file = findDigestFile(dataRoot, digestId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('EXPORT_DIGEST_NOT_FOUND', `Digest not found: ${digestId}`, {});
  }

  const includePrivate = options.includePrivate === true || options.includePrivate === 'true';
  const profileFlag = options.profile;
  const shareableFlag = options.shareable === true;
  const PRIVATE_NOTE_PROFILES = new Set(['quick-review', 'topic-summary']);
  let effectiveProfile = profileFlag;
  let includePrivateNotes = false;
  if (shareableFlag) {
    effectiveProfile = 'shareable-review';
    includePrivateNotes = false;
  } else if (includePrivate) {
    effectiveProfile = profileFlag && PRIVATE_NOTE_PROFILES.has(profileFlag) ? profileFlag : 'quick-review';
    includePrivateNotes = true;
  }

  const rendered = renderDigestForOutput(dataRoot, digestId, {
    profile: effectiveProfile,
    includePrivateNotes
  });

  const body = rendered.markdown;
  const bytes = Buffer.byteLength(body, 'utf8');
  const topicId = rendered.topic_id;
  const defaultDir = topicExportsDir(dataRoot, topicId, { topicsDirName }).slice(dataRoot.length).replace(/^\/+/, '');
  const defaultFilename = `digest-${digestId}.md`;
  const { resolvedPath, relativePath } = resolveExportOutPath({
    dataRoot,
    topicId,
    defaultDir,
    requestedOutPath: options.outPath,
    defaultFilename
  });
  assertNoExistingFile(resolvedPath);

  atomicWriteUtf8(resolvedPath, body, { allowedRoot, errorCode: 'EXPORT_WRITE_ERROR' });

  return projectExportResult({
    status: 'DIGEST_EXPORTED',
    objectType: 'digest',
    objectId: digestId,
    topicId,
    format: 'markdown',
    profile: effectiveProfile,
    relativePath,
    bytes
  });
}

export function exportFeynmanMarkdown(arg1, arg2, arg3) {
  let dataRoot, interactionId, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    interactionId = arg1.interactionId;
    options = arg1;
  } else {
    dataRoot = arg1;
    interactionId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  if (!interactionId) {
    throw new StudyCatchError('EXPORT_INTERACTION_ID_REQUIRED', '--interaction-id is required for export feynman.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;

  const file = findInteractionFile(dataRoot, interactionId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('EXPORT_INTERACTION_NOT_FOUND', `Feynman interaction not found: ${interactionId}`, {});
  }

  const { record } = getInteraction(dataRoot, interactionId, { topicsDirName });
  const includePrivate = options.includePrivate === true || options.includePrivate === 'true';

  const body = renderFeynmanMarkdown({ record, includePrivate });
  const bytes = Buffer.byteLength(body, 'utf8');
  const topicId = record.topic_id;
  const defaultDir = topicExportsDir(dataRoot, topicId, { topicsDirName }).slice(dataRoot.length).replace(/^\/+/, '');
  const defaultFilename = `feynman-${interactionId}.md`;
  const { resolvedPath, relativePath } = resolveExportOutPath({
    dataRoot,
    topicId,
    defaultDir,
    requestedOutPath: options.outPath,
    defaultFilename
  });
  assertNoExistingFile(resolvedPath);

  atomicWriteUtf8(resolvedPath, body, { allowedRoot, errorCode: 'EXPORT_WRITE_ERROR' });

  return projectExportResult({
    status: 'FEYNMAN_EXPORTED',
    objectType: 'feynman',
    objectId: interactionId,
    topicId,
    format: 'markdown',
    relativePath,
    bytes,
    included_private: includePrivate
  });
}

function renderFeynmanMarkdown({ record, includePrivate }) {
  const lines = [];
  lines.push(`# Feynman Interaction — ${record.topic_id}`, '');
  lines.push(`interaction_id: ${record.interaction_id}`);
  lines.push(`topic_id: ${record.topic_id}`);
  if (record.digest_id) lines.push(`digest_id: ${record.digest_id}`);
  lines.push(`interaction_type: ${record.interaction_type}`);
  lines.push(`status: ${record.status}`);
  lines.push(`created_at: ${record.created_at}`, '');

  if (includePrivate) {
    lines.push('## Prompt', '');
    lines.push(record.prompt ?? '(empty)', '');
    lines.push('## Learner Response', '');
    lines.push(record.learner_response ?? '(empty)', '');
    lines.push('## Agent Feedback', '');
    const fb = record.agent_feedback ?? {};
    lines.push(`- source: ${fb.source ?? 'agent-suggested'}`);
    lines.push(`- verified: ${fb.verified === true ? 'true' : 'false'}`);
    lines.push('', fb.text ?? '(empty)', '');
    if (record.user_correction) {
      lines.push('## User Correction', '');
      lines.push(record.user_correction, '');
    }
  } else {
    lines.push('## Prompt', '');
    lines.push('(hidden in default export — use --include-private)', '');
    lines.push('## Learner Response', '');
    lines.push('(hidden in default export)', '');
    lines.push('## Agent Feedback', '');
    lines.push(`- source: ${record.agent_feedback?.source ?? 'agent-suggested'}`);
    lines.push(`- verified: ${record.agent_feedback?.verified === true ? 'true' : 'false'}`);
    lines.push('- text: (hidden in default export)', '');
  }

  return lines.join('\n') + '\n';
}
