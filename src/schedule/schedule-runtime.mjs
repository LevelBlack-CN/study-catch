import { join } from 'node:path';
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateTimestampedId } from '../lib/id-generator.mjs';
import { nowISO, optionalString as optStr } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId } from '../topic/active-topic-state.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { validateCadence, validateProfile, advanceDate } from './schedule-body.mjs';

function schedulesDir(dataRoot, { stateDirName = 'state' } = {}) {
  return join(dataRoot, stateDirName, 'review-schedules');
}

function scheduleFilePath(dataRoot, scheduleId, opts) {
  return join(schedulesDir(dataRoot, opts), `${scheduleId}.md`);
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

export function addSchedule(arg1, arg2, arg3) {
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
    throw new StudyCatchError('SCHEDULE_DRAFT_REQUIRED', 'Schedule payload is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const stateDirName = options.stateDirName ?? 'state';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const topicId = resolveTopic(dataRoot, draft, { topicsDirName });
  const cadence = validateCadence(draft.cadence);
  const digestProfile = validateProfile(draft.digest_profile);
  const nextDueAt = optStr(draft, 'next_due_at') ?? now;
  const enabled = draft.enabled !== false;

  const scheduleId = draft.schedule_id ?? generateTimestampedId('sch', { now: new Date(now) });

  const record = {
    object_type: 'review-schedule',
    schema_version: 1,
    schedule_id: scheduleId,
    topic_id: topicId,
    cadence,
    next_due_at: nextDueAt,
    digest_profile: digestProfile,
    enabled,
    last_completed_at: null,
    created_at: now,
    updated_at: now
  };

  mkdirSync(schedulesDir(dataRoot, { stateDirName }), { recursive: true });
  writeCanonicalMarkdown(scheduleFilePath(dataRoot, scheduleId, { stateDirName }), record, '', { allowedRoot, errorCode: 'SCHEDULE_WRITE_ERROR' });

  return record;
}

function collectSchedules(dataRoot, { stateDirName = 'state' } = {}) {
  const dir = schedulesDir(dataRoot, { stateDirName });
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.name.endsWith('.md')) continue;
    try {
      const { frontmatter } = readCanonicalMarkdown(join(dir, entry.name));
      if (frontmatter && frontmatter.object_type === 'review-schedule') {
        out.push(frontmatter);
      }
    } catch {}
  }
  return out;
}

export function listSchedules(dataRoot, { stateDirName = 'state', topicsDirName = 'topics', topicId } = {}) {
  const all = collectSchedules(dataRoot, { stateDirName });
  if (!topicId) return all;
  return all.filter(s => s.topic_id === topicId);
}

export function findScheduleFile(dataRoot, scheduleId, { stateDirName = 'state' } = {}) {
  const candidate = scheduleFilePath(dataRoot, scheduleId, { stateDirName });
  if (existsSync(candidate)) return candidate;
  return null;
}

export function getSchedule(dataRoot, scheduleId, opts = {}) {
  const file = findScheduleFile(dataRoot, scheduleId, opts);
  if (!file) {
    throw new StudyCatchError('SCHEDULE_NOT_FOUND', `Schedule not found: ${scheduleId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(file);
  return { file, record: frontmatter };
}

export function listDue(arg1, arg2, arg3) {
  let dataRoot, atIso, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    atIso = arg1.at;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp };
  } else {
    dataRoot = arg1;
    atIso = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  const stateDirName = options.stateDirName ?? 'state';
  const reference = atIso ?? nowISO();
  const referenceMs = new Date(reference).getTime();
  if (Number.isNaN(referenceMs)) {
    throw new StudyCatchError('SCHEDULE_DATE_INVALID', `--at is not a valid ISO timestamp: "${reference}".`, {});
  }

  const all = collectSchedules(dataRoot, { stateDirName });
  const due = [];
  for (const sched of all) {
    if (sched.enabled !== true) continue;
    const dueMs = new Date(sched.next_due_at).getTime();
    if (Number.isNaN(dueMs)) continue;
    if (dueMs <= referenceMs) due.push(sched);
  }
  return { at: reference, count: due.length, items: due };
}

export function completeSchedule(dataRoot, scheduleId, opts = {}) {
  const stateDirName = opts.stateDirName ?? 'state';
  const allowedRoot = opts.allowedRoot ?? dataRoot;
  const now = opts.now ?? nowISO();

  const { file, record } = getSchedule(dataRoot, scheduleId, { stateDirName });

  record.last_completed_at = now;
  record.next_due_at = advanceDate(record.next_due_at, record.cadence);
  record.updated_at = now;

  writeCanonicalMarkdown(file, record, '', { allowedRoot, errorCode: 'SCHEDULE_WRITE_ERROR' });
  return record;
}
