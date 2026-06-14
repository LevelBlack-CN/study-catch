import { join } from 'node:path';
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateTimestampedId } from '../lib/id-generator.mjs';
import { nowISO, optionalString as optStr, optionalArray } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId } from '../topic/active-topic-state.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import {
  validateTagType,
  validateTagStatus,
  validateVisibility,
  initialStatusForType,
  normalizeTargetRefs,
  assertLabel
} from './tag-body.mjs';

function tagsDir(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return join(dataRoot, topicsDirName, topicId, 'tags');
}

function tagFilePath(dataRoot, topicId, tagId, opts) {
  return join(tagsDir(dataRoot, topicId, opts), `${tagId}.md`);
}

function resolveTopic(dataRoot, draft, { topicsDirName = 'topics' } = {}) {
  if (draft.topic_id && draft.topic_id !== '_unrouted') {
    getTopic(dataRoot, draft.topic_id, { topicsDirName });
    return draft.topic_id;
  }
  const activeId = readActiveTopicId(dataRoot);
  if (!activeId) {
    throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
  }
  getTopic(dataRoot, activeId, { topicsDirName });
  return activeId;
}

export function addTag(arg1, arg2, arg3) {
  let dataRoot, draft, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    draft = arg1.draft;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    draft = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    throw new StudyCatchError('TAG_DRAFT_REQUIRED', 'Tag payload is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();
  const tagType = validateTagType(draft.tag_type ?? 'user');
  const label = assertLabel(draft.label);
  const topicId = resolveTopic(dataRoot, { ...draft, tag_type: tagType }, { topicsDirName });

  const tagId = draft.tag_id ?? generateTimestampedId('tag', { now: new Date(now) });
  const initialStatus = initialStatusForType(tagType);
  const visibility = validateVisibility(optStr(draft, 'visibility'));
  const targetRefs = normalizeTargetRefs(optionalArray(draft, 'target_refs'));

  const record = {
    object_type: 'tag',
    schema_version: 1,
    tag_id: tagId,
    topic_id: topicId,
    label,
    tag_type: tagType,
    status: initialStatus,
    visibility,
    target_refs: targetRefs,
    created_at: now,
    updated_at: now
  };

  mkdirSync(tagsDir(dataRoot, topicId, { topicsDirName }), { recursive: true });
  writeCanonicalMarkdown(tagFilePath(dataRoot, topicId, tagId, { topicsDirName }), record, '', { allowedRoot, errorCode: 'TAG_WRITE_ERROR' });

  return record;
}

export function listTags(arg1, arg2, arg3) {
  let dataRoot, topicId, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    topicId = arg1.topicId;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    topicId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  const topicsDirName = options.topicsDirName ?? 'topics';

  if (!topicId || (typeof topicId === 'string' && topicId.trim() === '')) {
    const activeId = readActiveTopicId(dataRoot);
    if (!activeId) {
      throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
    }
    topicId = activeId;
  }

  getTopic(dataRoot, topicId, { topicsDirName });
  return collectTags(tagsDir(dataRoot, topicId, { topicsDirName }));
}

function collectTags(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    if (!entry.name.endsWith('.md')) continue;
    try {
      const { frontmatter } = readCanonicalMarkdown(join(dir, entry.name));
      if (frontmatter && frontmatter.object_type === 'tag') {
        out.push(frontmatter);
      }
    } catch {}
  }
  return out;
}

export function findTagFile(dataRoot, tagId, { topicsDirName = 'topics' } = {}) {
  const topicsRoot = join(dataRoot, topicsDirName);
  if (!existsSync(topicsRoot)) return null;
  const topicEntries = readdirSync(topicsRoot, { withFileTypes: true });
  for (const entry of topicEntries) {
    if (!entry.isDirectory()) continue;
    const candidate = join(topicsRoot, entry.name, 'tags', `${tagId}.md`);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function getTag(dataRoot, tagId, opts = {}) {
  const topicsDirName = opts.topicsDirName ?? 'topics';
  const path = findTagFile(dataRoot, tagId, { topicsDirName });
  if (!path) {
    throw new StudyCatchError('TAG_NOT_FOUND', `Tag not found: ${tagId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(path);
  return { file: path, record: frontmatter };
}

function transitionTagStatus(dataRoot, tagId, targetStatus, opts = {}) {
  const topicsDirName = opts.topicsDirName ?? 'topics';
  const allowedRoot = opts.allowedRoot ?? dataRoot;
  const now = opts.now ?? nowISO();

  const { file, record } = getTag(dataRoot, tagId, { topicsDirName });

  if (record.status !== 'pending') {
    throw new StudyCatchError('TAG_NOT_PENDING', `Tag "${tagId}" is not pending (status="${record.status}").`, {});
  }

  validateTagStatus(targetStatus);
  record.status = targetStatus;
  record.updated_at = now;
  writeCanonicalMarkdown(file, record, '', { allowedRoot, errorCode: 'TAG_WRITE_ERROR' });
  return record;
}

export function confirmTag(dataRoot, tagId, opts = {}) {
  return transitionTagStatus(dataRoot, tagId, 'confirmed', opts);
}

export function rejectTag(dataRoot, tagId, opts = {}) {
  return transitionTagStatus(dataRoot, tagId, 'rejected', opts);
}
