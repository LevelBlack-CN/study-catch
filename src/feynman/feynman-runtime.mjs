import { join } from 'node:path';
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateTimestampedId } from '../lib/id-generator.mjs';
import { nowISO, optionalString as optStr } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId } from '../topic/active-topic-state.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { findDigestFile } from '../digest/digest-runtime.mjs';
import {
  validateInteractionType,
  assertCanTransition,
  assertPrompt,
  assertAnswer,
  assertFeedback,
  emptyAgentFeedback,
  buildAgentFeedback
} from './feynman-body.mjs';

function feynmanDir(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return join(dataRoot, topicsDirName, topicId, 'feynman');
}

function interactionFilePath(dataRoot, topicId, interactionId, opts) {
  return join(feynmanDir(dataRoot, topicId, opts), `${interactionId}.md`);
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

function ensureDigestExists(dataRoot, digestId, { topicsDirName = 'topics' } = {}) {
  if (!digestId) return undefined;
  const file = findDigestFile(dataRoot, digestId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('FEYNMAN_DIGEST_NOT_FOUND', `Digest not found: ${digestId}`, {});
  }
  return digestId;
}

function appendRevision(record, action, at, summary) {
  if (!Array.isArray(record.revision_history)) {
    record.revision_history = [];
  }
  const nextRevision = record.revision_history.length + 1;
  record.revision_history.push({
    revision: nextRevision,
    action,
    at,
    summary: summary ?? ''
  });
  record.updated_at = at;
}

export function startInteraction(arg1, arg2, arg3) {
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
    throw new StudyCatchError('FEYNMAN_DRAFT_REQUIRED', 'Feynman payload is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const topicId = resolveTopic(dataRoot, draft, { topicsDirName });
  const interactionType = validateInteractionType(optStr(draft, 'interaction_type'));
  const digestId = ensureDigestExists(dataRoot, optStr(draft, 'digest_id'), { topicsDirName });
  const prompt = assertPrompt(draft.prompt);

  const interactionId = draft.interaction_id ?? generateTimestampedId('feyn', { now: new Date(now) });

  const record = {
    object_type: 'feynman-interaction',
    schema_version: 1,
    interaction_id: interactionId,
    topic_id: topicId,
    ...(digestId ? { digest_id: digestId } : {}),
    interaction_type: interactionType,
    status: 'draft',
    prompt,
    learner_response: '',
    agent_feedback: emptyAgentFeedback(),
    user_correction: '',
    revision_history: [],
    created_at: now,
    updated_at: now
  };

  appendRevision(record, 'start', now, `interaction started (type=${interactionType}${digestId ? `, digest=${digestId}` : ''})`);

  mkdirSync(feynmanDir(dataRoot, topicId, { topicsDirName }), { recursive: true });
  writeCanonicalMarkdown(
    interactionFilePath(dataRoot, topicId, interactionId, { topicsDirName }),
    record,
    '',
    { allowedRoot, errorCode: 'FEYNMAN_WRITE_ERROR' }
  );

  return record;
}

export function findInteractionFile(dataRoot, interactionId, { topicsDirName = 'topics' } = {}) {
  const topicsRoot = join(dataRoot, topicsDirName);
  if (!existsSync(topicsRoot)) return null;
  for (const entry of readdirSync(topicsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = join(topicsRoot, entry.name, 'feynman', `${interactionId}.md`);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function getInteraction(dataRoot, interactionId, { topicsDirName = 'topics' } = {}) {
  const file = findInteractionFile(dataRoot, interactionId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('FEYNMAN_INTERACTION_NOT_FOUND', `Feynman interaction not found: ${interactionId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(file);
  return { file, record: frontmatter };
}

export function answerInteraction(arg1, arg2, arg3, arg4) {
  let dataRoot, interactionId, answer, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    interactionId = arg1.interactionId;
    answer = arg1.answer;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    interactionId = arg2;
    answer = arg3;
    const opts = (arg4 && typeof arg4 === 'object' && !Array.isArray(arg4)) ? arg4 : {};
    options = opts;
  }

  if (!interactionId) {
    throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const { file, record } = getInteraction(dataRoot, interactionId, { topicsDirName });

  assertCanTransition(record.status, 'answered');
  const normalizedAnswer = assertAnswer(answer);
  record.learner_response = normalizedAnswer;
  record.status = 'answered';
  appendRevision(record, 'answer', now, `learner response recorded (${normalizedAnswer.length} chars)`);

  writeCanonicalMarkdown(file, record, '', { allowedRoot, errorCode: 'FEYNMAN_WRITE_ERROR' });
  return record;
}

export function recordFeedback(arg1, arg2, arg3, arg4) {
  let dataRoot, interactionId, feedbackInput, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    interactionId = arg1.interactionId;
    feedbackInput = arg1.feedback;
    options = { ...(arg1.workspacePaths ?? {}), allowedRoot: arg1.allowedRoot, source: arg1.source };
  } else {
    dataRoot = arg1;
    interactionId = arg2;
    feedbackInput = arg3;
    const opts = (arg4 && typeof arg4 === 'object' && !Array.isArray(arg4)) ? arg4 : {};
    options = opts;
  }

  if (!interactionId) {
    throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const { file, record } = getInteraction(dataRoot, interactionId, { topicsDirName });

  assertCanTransition(record.status, 'feedback');

  let feedbackText;
  let feedbackSource;
  if (feedbackInput !== null && typeof feedbackInput === 'object' && !Array.isArray(feedbackInput)) {
    feedbackText = assertFeedback(feedbackInput.text);
    feedbackSource = optStr(feedbackInput, 'source');
  } else {
    feedbackText = assertFeedback(feedbackInput);
    feedbackSource = optStr(options, 'source');
  }

  record.agent_feedback = buildAgentFeedback({ text: feedbackText, source: feedbackSource });
  record.status = 'feedback';
  appendRevision(record, 'feedback', now, `agent feedback recorded (${feedbackText.length} chars, verified=false)`);

  writeCanonicalMarkdown(file, record, '', { allowedRoot, errorCode: 'FEYNMAN_WRITE_ERROR' });
  return record;
}

export function completeInteraction(arg1, arg2, arg3, arg4) {
  let dataRoot, interactionId, userCorrection, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    interactionId = arg1.interactionId;
    userCorrection = arg1.userCorrection;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    interactionId = arg2;
    userCorrection = arg3;
    const opts = (arg4 && typeof arg4 === 'object' && !Array.isArray(arg4)) ? arg4 : {};
    options = opts;
  }

  if (!interactionId) {
    throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const { file, record } = getInteraction(dataRoot, interactionId, { topicsDirName });

  assertCanTransition(record.status, 'completed');

  if (typeof userCorrection === 'string' && userCorrection.trim() !== '') {
    record.user_correction = userCorrection.trim();
  }

  record.status = 'completed';
  const correctionNote = record.user_correction ? `, user_correction recorded (${record.user_correction.length} chars)` : '';
  appendRevision(record, 'complete', now, `interaction completed${correctionNote}`);

  writeCanonicalMarkdown(file, record, '', { allowedRoot, errorCode: 'FEYNMAN_WRITE_ERROR' });
  return record;
}

export function listInteractions(arg1, arg2, arg3) {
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

  const dir = feynmanDir(dataRoot, topicId, { topicsDirName });
  if (!existsSync(dir)) return [];

  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.name.endsWith('.md')) continue;
    try {
      const { frontmatter } = readCanonicalMarkdown(join(dir, entry.name));
      if (frontmatter && frontmatter.object_type === 'feynman-interaction') {
        out.push(frontmatter);
      }
    } catch {}
  }
  return out;
}
