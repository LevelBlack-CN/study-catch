import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { atomicWriteUtf8 } from '../lib/atomic-write.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { getDigest, findDigestFile } from '../digest/digest-runtime.mjs';
import { getInteraction, findInteractionFile } from '../feynman/feynman-runtime.mjs';
import {
  resolveExportOutPath,
  assertNoExistingFile
} from './export-body.mjs';
import { projectExportResult } from './export-report-projection.mjs';

const TOPIC_LEVEL_EXPORT_DIR_NAME = 'exports';

function topicExportsDir(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return join(dataRoot, topicsDirName, topicId, TOPIC_LEVEL_EXPORT_DIR_NAME);
}

function topicExportsRelativeDir(dataRoot, topicId) {
  const abs = topicExportsDir(dataRoot, topicId);
  return abs.slice(dataRoot.length).replace(/^\/+/, '');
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

function summarizeSectionEntries(entries, { limit = 25 } = {}) {
  if (!Array.isArray(entries)) return [];
  const out = [];
  for (const entry of entries) {
    if (typeof entry === 'string') {
      out.push(entry);
      continue;
    }
    if (entry !== null && typeof entry === 'object' && typeof entry.text === 'string') {
      const tag = entry.source === 'agent-suggested' ? ' (agent suggestion)' : '';
      const statusTag = entry.status === 'unverified' ? ' [unverified]' : '';
      out.push(`${entry.text}${tag}${statusTag}`);
      continue;
    }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

export function exportTopicMarkmap(arg1, arg2, arg3) {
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
    throw new StudyCatchError('EXPORT_TOPIC_ID_REQUIRED', '--topic-id is required for export markmap.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;

  const topic = getTopic(dataRoot, topicId, { topicsDirName });

  const captureCount = countRecursiveMarkdown(join(dataRoot, topicsDirName, topicId, 'captures'));
  const materialCount = countFiles(join(dataRoot, topicsDirName, topicId, 'materials', 'records'));
  const tagCount = countFiles(join(dataRoot, topicsDirName, topicId, 'tags'));
  const digestCount = countFiles(join(dataRoot, topicsDirName, topicId, 'digests'));
  const feynmanCount = countFiles(join(dataRoot, topicsDirName, topicId, 'feynman'));

  const body = renderTopicMarkmap({
    topic,
    counts: { captures: captureCount, materials: materialCount, tags: tagCount, digests: digestCount, feynman: feynmanCount }
  });

  const bytes = Buffer.byteLength(body, 'utf8');
  const defaultDir = topicExportsRelativeDir(dataRoot, topicId);
  const defaultFilename = `topic-${topicId}-markmap.md`;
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
    status: 'MARKMAP_EXPORTED',
    objectType: 'topic',
    objectId: topicId,
    format: 'markmap',
    relativePath,
    bytes
  });
}

function renderTopicMarkmap({ topic, counts }) {
  const title = topic.title ?? topic.topic_id;
  const lines = [];
  lines.push(`# ${title}`, '');
  lines.push(`## Captures (${counts.captures})`, '');
  lines.push(`## Materials (${counts.materials})`, '');
  lines.push(`## Tags (${counts.tags})`, '');
  lines.push(`## Digests (${counts.digests})`, '');
  lines.push(`## Feynman Interactions (${counts.feynman})`, '');
  return lines.join('\n') + '\n';
}

export function exportDigestMarkmap(arg1, arg2, arg3) {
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
    throw new StudyCatchError('EXPORT_DIGEST_ID_REQUIRED', '--digest-id is required for export markmap.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;

  const file = findDigestFile(dataRoot, digestId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('EXPORT_DIGEST_NOT_FOUND', `Digest not found: ${digestId}`, {});
  }

  const record = getDigest(dataRoot, digestId, { topicsDirName });
  const sections = record.sections ?? {};

  const body = renderDigestMarkmap({ record, sections });
  const bytes = Buffer.byteLength(body, 'utf8');
  const topicId = record.topic_id;
  const defaultDir = topicExportsRelativeDir(dataRoot, topicId);
  const defaultFilename = `digest-${digestId}-markmap.md`;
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
    status: 'MARKMAP_EXPORTED',
    objectType: 'digest',
    objectId: digestId,
    topicId,
    format: 'markmap',
    relativePath,
    bytes
  });
}

function renderDigestMarkmap({ record, sections }) {
  const lines = [];
  lines.push(`# Digest ${record.digest_id}`, '');
  lines.push(`## Observations`);
  for (const item of summarizeSectionEntries(sections.observations)) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  lines.push(`## Hypotheses`);
  for (const item of summarizeSectionEntries(sections.hypotheses)) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  lines.push(`## Questions`);
  for (const item of summarizeSectionEntries(sections.questions)) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  lines.push(`## Agent Suggestions`);
  for (const item of summarizeSectionEntries(sections.agent_suggestions)) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  lines.push(`## Next Actions`);
  for (const item of summarizeSectionEntries(sections.next_actions)) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  return lines.join('\n') + '\n';
}

export function exportFeynmanMarkmap(arg1, arg2, arg3) {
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
    throw new StudyCatchError('EXPORT_INTERACTION_ID_REQUIRED', '--interaction-id is required for export markmap.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;

  const file = findInteractionFile(dataRoot, interactionId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('EXPORT_INTERACTION_NOT_FOUND', `Feynman interaction not found: ${interactionId}`, {});
  }

  const { record } = getInteraction(dataRoot, interactionId, { topicsDirName });

  const body = renderFeynmanMarkmap({ record });
  const bytes = Buffer.byteLength(body, 'utf8');
  const topicId = record.topic_id;
  const defaultDir = topicExportsRelativeDir(dataRoot, topicId);
  const defaultFilename = `feynman-${interactionId}-markmap.md`;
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
    status: 'MARKMAP_EXPORTED',
    objectType: 'feynman',
    objectId: interactionId,
    topicId,
    format: 'markmap',
    relativePath,
    bytes
  });
}

function renderFeynmanMarkmap({ record }) {
  const lines = [];
  lines.push(`# Feynman ${record.interaction_id}`, '');
  lines.push('## Metadata');
  lines.push(`- topic: ${record.topic_id}`);
  if (record.digest_id) lines.push(`- digest: ${record.digest_id}`);
  lines.push(`- type: ${record.interaction_type}`);
  lines.push(`- status: ${record.status}`);
  lines.push('');
  lines.push('## Status Trail');
  lines.push('- draft');
  if (record.status === 'answered' || record.status === 'feedback' || record.status === 'completed') {
    lines.push('- answered');
  }
  if (record.status === 'feedback' || record.status === 'completed') {
    lines.push('- feedback');
  }
  if (record.status === 'completed') {
    lines.push('- completed');
  }
  lines.push('');
  return lines.join('\n') + '\n';
}
