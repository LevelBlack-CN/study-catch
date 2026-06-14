import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { StudyCatchError } from '../lib/errors.mjs';

const ACTIVE_TOPIC_FILENAME = 'active-topic.md';

function stateDir(dataRoot, workspaceConfig) {
  return join(dataRoot, workspaceConfig?.state_dir ?? 'state');
}

export function readActiveTopicId(dataRoot, { workspaceConfig } = {}) {
  const dir = stateDir(dataRoot, workspaceConfig);
  const filePath = join(dir, ACTIVE_TOPIC_FILENAME);
  if (!existsSync(filePath)) return null;
  const { frontmatter } = readCanonicalMarkdown(filePath);
  return frontmatter.topic_id ?? null;
}

export function readActiveTopic(dataRoot, { workspaceConfig } = {}) {
  const dir = stateDir(dataRoot, workspaceConfig);
  const filePath = join(dir, ACTIVE_TOPIC_FILENAME);
  if (!existsSync(filePath)) return null;
  const { frontmatter } = readCanonicalMarkdown(filePath);
  return frontmatter;
}

export function setActiveTopic(dataRoot, topicId, { allowedRoot, workspaceConfig } = {}) {
  const dir = stateDir(dataRoot, workspaceConfig);
  const filePath = join(dir, ACTIVE_TOPIC_FILENAME);
  writeCanonicalMarkdown(
    filePath,
    { object_type: 'active-topic-state', schema_version: 1, topic_id: topicId, updated_at: new Date().toISOString() },
    '',
    { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'ACTIVE_TOPIC_WRITE_ERROR' }
  );
  return topicId;
}

export function clearActiveTopic(dataRoot, { allowedRoot, workspaceConfig } = {}) {
  const dir = stateDir(dataRoot, workspaceConfig);
  const filePath = join(dir, ACTIVE_TOPIC_FILENAME);
  if (existsSync(filePath)) {
    writeCanonicalMarkdown(
      filePath,
      { object_type: 'active-topic-state', schema_version: 1, topic_id: null, updated_at: new Date().toISOString() },
      '',
      { allowedRoot: allowedRoot ?? dataRoot, errorCode: 'ACTIVE_TOPIC_WRITE_ERROR' }
    );
  }
  return null;
}

export { setActiveTopic as writeActiveTopic };
