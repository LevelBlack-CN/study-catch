import { join } from 'node:path';
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateTopicId, generateTimestampedId } from '../lib/id-generator.mjs';
import { nowISO, requireString, optionalEnum, optionalString as optStr, optionalArray } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId, setActiveTopic } from './active-topic-state.mjs';

const VALID_TOPIC_STATUS = Object.freeze(['active', 'paused', 'archived', 'demo']);
const VALID_VISIBILITY = Object.freeze(['private', 'local', 'shareable']);
const DEFAULT_STATUS = 'active';
const DEFAULT_VISIBILITY = 'private';

function topicDir(dataRoot, topicId, topicsDirName = 'topics') {
  return join(dataRoot, topicsDirName, topicId);
}

function topicFilePath(dataRoot, topicId, topicsDirName = 'topics') {
  return join(topicDir(dataRoot, topicId, topicsDirName), 'topic.md');
}

export function initializeTopicDirectory(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  const tDir = topicDir(dataRoot, topicId, topicsDirName);
  mkdirSync(tDir, { recursive: true });
  mkdirSync(join(tDir, 'captures'), { recursive: true });
  mkdirSync(join(tDir, 'attachments'), { recursive: true });
  return tDir;
}

export function createTopic(dataRoot, input, { topicsDirName = 'topics', allowedRoot, activate } = {}) {
  const title = requireString(input, 'title', 'TOPIC_TITLE_REQUIRED');
  const topicId = input.topic_id ?? generateTopicId();
  const now = nowISO();

  const record = {
    topic_id: topicId,
    title,
    aliases: optionalArray(input, 'aliases'),
    status: optionalEnum(input, 'status', VALID_TOPIC_STATUS, 'TOPIC_STATUS_INVALID') ?? DEFAULT_STATUS,
    created_at: now,
    updated_at: now,
    folder_path: topicId,
    learning_purpose: optStr(input, 'learning_purpose') ?? '',
    plan_references: optionalArray(input, 'plan_references'),
    default_tags: optionalArray(input, 'default_tags'),
    visibility: optionalEnum(input, 'visibility', VALID_VISIBILITY, 'TOPIC_VISIBILITY_INVALID') ?? DEFAULT_VISIBILITY
  };

  const tDir = topicDir(dataRoot, topicId, topicsDirName);
  if (existsSync(tDir)) {
    throw new StudyCatchError('TOPIC_ALREADY_EXISTS', `Topic directory already exists: ${topicId}`, {});
  }
  initializeTopicDirectory(dataRoot, topicId, { topicsDirName });

  const filePath = join(tDir, 'topic.md');
  writeCanonicalMarkdown(filePath, record, '', { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'TOPIC_WRITE_ERROR' });

  const currentActive = readActiveTopicId(dataRoot);
  if (activate !== false && currentActive === null) {
    setActiveTopic(dataRoot, topicId, { allowedRoot });
  }

  return record;
}

export function listTopics(dataRoot, { topicsDirName = 'topics' } = {}) {
  const topicsRoot = join(dataRoot, topicsDirName);
  if (!existsSync(topicsRoot)) return [];

  const activeId = readActiveTopicId(dataRoot);
  const entries = readdirSync(topicsRoot, { withFileTypes: true });
  const topics = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const mdPath = join(topicsRoot, entry.name, 'topic.md');
    if (!existsSync(mdPath)) continue;
    try {
      const { frontmatter } = readCanonicalMarkdown(mdPath);
      frontmatter.is_active = frontmatter.topic_id === activeId;
      topics.push(frontmatter);
    } catch {}
  }

  return topics;
}

export function getTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  const filePath = topicFilePath(dataRoot, topicId, topicsDirName);
  if (!existsSync(filePath)) {
    throw new StudyCatchError('TOPIC_NOT_FOUND', `Topic not found: ${topicId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(filePath);
  return frontmatter;
}

export function switchTopic(dataRoot, topicId, { topicsDirName = 'topics', allowedRoot } = {}) {
  getTopic(dataRoot, topicId, { topicsDirName });
  setActiveTopic(dataRoot, topicId, { allowedRoot });
  return topicId;
}

export function currentTopic(dataRoot, { topicsDirName = 'topics' } = {}) {
  const activeId = readActiveTopicId(dataRoot);
  if (!activeId) return null;
  try {
    return getTopic(dataRoot, activeId, { topicsDirName });
  } catch {
    return null;
  }
}

const VALID_REFERENCE_TYPE = Object.freeze(['html', 'markdown', 'file', 'folder', 'url']);
const VALID_REFERENCE_STATUS = Object.freeze(['active', 'archived', 'missing']);

export function linkTopicPlan(dataRoot, topicId, referenceInput, { topicsDirName = 'topics', allowedRoot } = {}) {
  getTopic(dataRoot, topicId, { topicsDirName });

  const now = nowISO();
  const referenceId = generateTimestampedId('plan', { now: new Date() });

  const reference = {
    reference_id: referenceId,
    reference_type: optionalEnum(referenceInput, 'reference_type', VALID_REFERENCE_TYPE, 'PLAN_REFERENCE_TYPE_INVALID') ?? 'markdown',
    path: optStr(referenceInput, 'path') ?? '',
    title: optStr(referenceInput, 'title') ?? '',
    status: optionalEnum(referenceInput, 'status', VALID_REFERENCE_STATUS, 'PLAN_REFERENCE_STATUS_INVALID') ?? 'active',
    created_at: now
  };

  const filePath = topicFilePath(dataRoot, topicId, topicsDirName);
  const { frontmatter, body } = readCanonicalMarkdown(filePath);

  if (!Array.isArray(frontmatter.plan_references)) {
    frontmatter.plan_references = [];
  }
  frontmatter.plan_references.push(reference);
  frontmatter.updated_at = now;

  writeCanonicalMarkdown(filePath, frontmatter, body, { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'TOPIC_WRITE_ERROR' });

  return {
    topic_id: topicId,
    reference_id: reference.reference_id,
    reference_type: reference.reference_type,
    title: reference.title,
    status: reference.status,
    relative_path: `${topicsDirName}/${topicId}/topic.md`
  };
}
