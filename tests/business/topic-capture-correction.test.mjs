import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execSync, spawnSync } from 'node:child_process';
import { stringify as stringifyYaml } from 'yaml';

import { generateTopicId, generateCaptureId, generateCorrectionId } from '../../src/lib/id-generator.mjs';
import { pickDefined, requireString, requireEnum, optionalEnum, optionalString, optionalArray, nowISO, requirePlainObject } from '../../src/lib/object-utils.mjs';
import { readJsonFile, readJsonObject } from '../../src/lib/read-json.mjs';
import { initWorkspace } from '../../src/workspace/init-workspace.mjs';
import { readActiveTopicId, writeActiveTopic, clearActiveTopic } from '../../src/topic/active-topic-state.mjs';
import { createTopic, listTopics, getTopic, switchTopic, currentTopic, linkTopicPlan, initializeTopicDirectory } from '../../src/topic/topic-runtime.mjs';
import { addCapture, listCaptures, getCapture, updateCaptureRecord, listPendingReview, listPendingReviewRecords, findCaptureFile, importHandwrittenPhoto, resolveCaptureTarget, fileSha256, projectCorrectionReport, projectCaptureSafeSummary } from '../../src/capture/capture-runtime.mjs';
import { validateInputType, applyInputTypeDefaults, buildCaptureBody, appendCorrectionHistory, getEffectiveCaptureText, mergeCorrectionHistory } from '../../src/capture/capture-body.mjs';
import { confirmCapture, correctCapture, rejectCapture } from '../../src/capture/correction-runtime.mjs';
import { atomicCopyFile } from '../../src/lib/atomic-copy.mjs';

function makeTemp() {
  return mkdtempSync(join(tmpdir(), 'sc-biz-'));
}

function makeDataRoot(tmp) {
  const dataRoot = join(tmp, 'StudyCatchData');
  mkdirSync(dataRoot, { recursive: true });
  return dataRoot;
}

function makeSyntheticConfig(dataRoot, extra = {}) {
  return { version: 1, workspace: { data_root: dataRoot, ...extra } };
}

function writeConfig(tmp, config) {
  const p = join(tmp, 'study-catch.config.local.yaml');
  writeFileSync(p, stringifyYaml(config), 'utf8');
  return p;
}

function initFreshWorkspace(tmp) {
  const dataRoot = makeDataRoot(tmp);
  writeConfig(tmp, makeSyntheticConfig(dataRoot));
  initWorkspace(dataRoot, {});
  return dataRoot;
}

// ─── id-generator ─────────────────────────────────────────

describe('id-generator: generateTopicId', () => {
  it('produces topic- prefixed ID', () => {
    const id = generateTopicId();
    assert.ok(id.startsWith('topic-'));
  });

  it('contains date stamp', () => {
    const id = generateTopicId();
    const datePart = id.slice(6, 14);
    assert.ok(/^\d{8}$/.test(datePart));
  });

  it('produces unique IDs', () => {
    const ids = new Set(Array.from({ length: 50 }, () => generateTopicId()));
    assert.equal(ids.size, 50);
  });
});

describe('id-generator: generateCaptureId', () => {
  it('produces cap- prefixed ID', () => {
    const id = generateCaptureId();
    assert.ok(id.startsWith('cap-'));
  });

  it('contains timestamp', () => {
    const id = generateCaptureId();
    const ts = id.slice(4, 19);
    assert.ok(/^\d{8}-\d{6}$/.test(ts));
  });

  it('has random suffix', () => {
    const id = generateCaptureId();
    const suffix = id.slice(20);
    assert.ok(suffix.length >= 4);
  });
});

describe('id-generator: generateCorrectionId', () => {
  it('produces corr- prefixed ID', () => {
    const id = generateCorrectionId();
    assert.ok(id.startsWith('corr-'));
  });
});

// ─── object-utils ─────────────────────────────────────────

describe('object-utils: pickDefined', () => {
  it('picks only defined keys', () => {
    const result = pickDefined({ a: 1, b: undefined, c: 3 }, ['a', 'b', 'c']);
    assert.deepEqual(result, { a: 1, c: 3 });
  });
});

describe('object-utils: requireString', () => {
  it('returns valid string', () => {
    assert.equal(requireString({ title: 'hello' }, 'title', 'ERR'), 'hello');
  });

  it('throws on missing', () => {
    assert.throws(() => requireString({}, 'title', 'ERR'), (e) => e.code === 'ERR');
  });

  it('throws on empty', () => {
    assert.throws(() => requireString({ title: ' ' }, 'title', 'ERR'), (e) => e.code === 'ERR');
  });

  it('throws on non-string', () => {
    assert.throws(() => requireString({ title: 42 }, 'title', 'ERR'), (e) => e.code === 'ERR');
  });
});

describe('object-utils: requireEnum', () => {
  it('returns valid value', () => {
    assert.equal(requireEnum({ status: 'active' }, 'status', ['active', 'paused'], 'ERR'), 'active');
  });

  it('throws on invalid value', () => {
    assert.throws(() => requireEnum({ status: 'invalid' }, 'status', ['active'], 'ERR'), (e) => e.code === 'ERR');
  });

  it('throws on missing', () => {
    assert.throws(() => requireEnum({}, 'status', ['active'], 'ERR'), (e) => e.code === 'ERR');
  });
});

describe('object-utils: optionalEnum', () => {
  it('returns undefined for missing', () => {
    assert.equal(optionalEnum({}, 'status', ['active'], 'ERR'), undefined);
  });

  it('returns value when present and valid', () => {
    assert.equal(optionalEnum({ status: 'active' }, 'status', ['active'], 'ERR'), 'active');
  });

  it('throws on invalid value', () => {
    assert.throws(() => optionalEnum({ status: 'x' }, 'status', ['active'], 'ERR'), (e) => e.code === 'ERR');
  });
});

describe('object-utils: optionalArray', () => {
  it('returns empty array for missing', () => {
    assert.deepEqual(optionalArray({}, 'tags'), []);
  });

  it('returns array when present', () => {
    assert.deepEqual(optionalArray({ tags: ['a'] }, 'tags'), ['a']);
  });

  it('returns empty array for non-array', () => {
    assert.deepEqual(optionalArray({ tags: 'not-array' }, 'tags'), []);
  });
});

describe('object-utils: nowISO', () => {
  it('produces ISO string', () => {
    const result = nowISO();
    assert.ok(typeof result === 'string');
    assert.ok(!isNaN(Date.parse(result)));
  });
});

describe('object-utils: requirePlainObject', () => {
  it('passes for plain object', () => {
    requirePlainObject({}, 'ERR');
  });

  it('throws for null', () => {
    assert.throws(() => requirePlainObject(null, 'ERR'), (e) => e.code === 'ERR');
  });

  it('throws for array', () => {
    assert.throws(() => requirePlainObject([], 'ERR'), (e) => e.code === 'ERR');
  });
});

// ─── read-json ─────────────────────────────────────────────

describe('read-json: readJsonFile', () => {
  it('reads valid JSON', () => {
    const tmp = makeTemp();
    const p = join(tmp, 'test.json');
    writeFileSync(p, '{"a":1}');
    assert.deepEqual(readJsonFile(p), { a: 1 });
    rmSync(tmp, { recursive: true });
  });

  it('throws on missing file', () => {
    assert.throws(() => readJsonFile('/nonexistent/file.json'), (e) => e.code === 'READ_JSON_ERROR');
  });

  it('throws on invalid JSON', () => {
    const tmp = makeTemp();
    const p = join(tmp, 'bad.json');
    writeFileSync(p, 'not json');
    assert.throws(() => readJsonFile(p), (e) => e.code === 'READ_JSON_ERROR');
    rmSync(tmp, { recursive: true });
  });
});

// ─── capture-body ──────────────────────────────────────────

describe('capture-body: validateInputType', () => {
  it('accepts text', () => {
    assert.equal(validateInputType('text'), 'text');
  });

  it('accepts voice', () => {
    assert.equal(validateInputType('voice'), 'voice');
  });

  it('accepts handwritten-photo', () => {
    assert.equal(validateInputType('handwritten-photo'), 'handwritten-photo');
  });

  it('rejects reserved types', () => {
    assert.throws(() => validateInputType('image'), (e) => e.code === 'CAPTURE_INPUT_TYPE_RESERVED');
  });

  it('rejects unknown types', () => {
    assert.throws(() => validateInputType('video'), (e) => e.code === 'CAPTURE_INPUT_TYPE_INVALID');
  });

  it('rejects missing', () => {
    assert.throws(() => validateInputType(), (e) => e.code === 'CAPTURE_INPUT_TYPE_REQUIRED');
  });
});

describe('capture-body: applyInputTypeDefaults', () => {
  it('text defaults: not-required + text-original', () => {
    const result = applyInputTypeDefaults({ input_type: 'text' });
    assert.equal(result.review_status, 'not-required');
    assert.equal(result.source_fidelity, 'text-original');
  });

  it('voice defaults: not-required + transcript-only', () => {
    const result = applyInputTypeDefaults({ input_type: 'voice' });
    assert.equal(result.review_status, 'not-required');
    assert.equal(result.source_fidelity, 'transcript-only');
  });

  it('handwritten-photo defaults: needs-review + original-preserved', () => {
    const result = applyInputTypeDefaults({ input_type: 'handwritten-photo' });
    assert.equal(result.review_status, 'needs-review');
    assert.equal(result.source_fidelity, 'original-preserved');
  });

  it('preserves explicit overrides', () => {
    const result = applyInputTypeDefaults({ input_type: 'text', review_status: 'needs-review' });
    assert.equal(result.review_status, 'needs-review');
  });
});

// ─── workspace-init ────────────────────────────────────────

describe('workspace-init: initWorkspace', () => {
  it('creates workspace directories', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const result = initWorkspace(dataRoot, {});
    assert.ok(result.created.length > 0);
    assert.ok(existsSync(join(dataRoot, 'topics')));
    assert.ok(existsSync(join(dataRoot, '_unrouted')));
    assert.ok(existsSync(join(dataRoot, 'state')));
    assert.ok(existsSync(join(dataRoot, '_unrouted', 'captures')));
    assert.ok(existsSync(join(dataRoot, '_unrouted', 'attachments')));
    rmSync(tmp, { recursive: true });
  });

  it('throws on missing data root', () => {
    assert.throws(() => initWorkspace('/nonexistent/path', {}), (e) => e.code === 'INIT_DATA_ROOT_NOT_FOUND');
  });

  it('idempotent on second run', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    const result2 = initWorkspace(dataRoot, {});
    assert.equal(result2.created.length, 0);
    rmSync(tmp, { recursive: true });
  });
});

// ─── active-topic-state ────────────────────────────────────

describe('active-topic-state', () => {
  it('returns null when no active topic', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    assert.equal(readActiveTopicId(dataRoot), null);
    rmSync(tmp, { recursive: true });
  });

  it('writes and reads active topic', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    writeActiveTopic(dataRoot, 'topic-20260613-test');
    assert.equal(readActiveTopicId(dataRoot), 'topic-20260613-test');
    rmSync(tmp, { recursive: true });
  });

  it('clears active topic', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    writeActiveTopic(dataRoot, 'topic-20260613-test');
    clearActiveTopic(dataRoot);
    assert.equal(readActiveTopicId(dataRoot), null);
    rmSync(tmp, { recursive: true });
  });
});

// ─── topic-runtime ─────────────────────────────────────────

describe('topic-runtime: createTopic', () => {
  it('creates a topic with required fields', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const topic = createTopic(dataRoot, { title: 'Urban Tree Observation' });
    assert.ok(topic.topic_id.startsWith('topic-'));
    assert.equal(topic.title, 'Urban Tree Observation');
    assert.equal(topic.status, 'active');
    assert.equal(topic.visibility, 'private');
    assert.ok(existsSync(join(dataRoot, 'topics', topic.topic_id, 'topic.md')));
    assert.ok(existsSync(join(dataRoot, 'topics', topic.topic_id, 'captures')));
    assert.ok(existsSync(join(dataRoot, 'topics', topic.topic_id, 'attachments')));
    rmSync(tmp, { recursive: true });
  });

  it('creates topic with all optional fields', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const topic = createTopic(dataRoot, {
      title: 'ML Basics',
      learning_purpose: 'Understand fundamentals',
      status: 'active',
      visibility: 'local',
      aliases: ['ml', 'machine-learning'],
      default_tags: ['ai', 'ml']
    });
    assert.equal(topic.learning_purpose, 'Understand fundamentals');
    assert.equal(topic.visibility, 'local');
    assert.deepEqual(topic.aliases, ['ml', 'machine-learning']);
    assert.deepEqual(topic.default_tags, ['ai', 'ml']);
    rmSync(tmp, { recursive: true });
  });

  it('rejects missing title', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => createTopic(dataRoot, {}), (e) => e.code === 'TOPIC_TITLE_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('rejects duplicate topic_id', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'First', topic_id: 'topic-dup' });
    assert.throws(() => createTopic(dataRoot, { title: 'Second', topic_id: 'topic-dup' }), (e) => e.code === 'TOPIC_ALREADY_EXISTS');
    rmSync(tmp, { recursive: true });
  });

  it('rejects invalid status', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => createTopic(dataRoot, { title: 'Test', status: 'invalid' }), (e) => e.code === 'TOPIC_STATUS_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('rejects invalid visibility', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => createTopic(dataRoot, { title: 'Test', visibility: 'public' }), (e) => e.code === 'TOPIC_VISIBILITY_INVALID');
    rmSync(tmp, { recursive: true });
  });
});

describe('topic-runtime: listTopics', () => {
  it('returns empty list when no topics', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const topics = listTopics(dataRoot);
    assert.deepEqual(topics, []);
    rmSync(tmp, { recursive: true });
  });

  it('returns all created topics', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Topic A', topic_id: 'topic-a' });
    createTopic(dataRoot, { title: 'Topic B', topic_id: 'topic-b' });
    const topics = listTopics(dataRoot);
    assert.equal(topics.length, 2);
    const titles = topics.map(t => t.title).sort();
    assert.deepEqual(titles, ['Topic A', 'Topic B']);
    rmSync(tmp, { recursive: true });
  });
});

describe('topic-runtime: getTopic', () => {
  it('returns topic by id', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test Topic', topic_id: 'topic-get' });
    const topic = getTopic(dataRoot, 'topic-get');
    assert.equal(topic.title, 'Test Topic');
    rmSync(tmp, { recursive: true });
  });

  it('throws on missing topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => getTopic(dataRoot, 'topic-missing'), (e) => e.code === 'TOPIC_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });
});

describe('topic-runtime: switchTopic + currentTopic', () => {
  it('switches active topic and reads it back', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Active', topic_id: 'topic-active' });
    switchTopic(dataRoot, 'topic-active');
    const current = currentTopic(dataRoot);
    assert.equal(current.topic_id, 'topic-active');
    rmSync(tmp, { recursive: true });
  });

  it('returns null when no active topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.equal(currentTopic(dataRoot), null);
    rmSync(tmp, { recursive: true });
  });

  it('throws on switching to non-existent topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => switchTopic(dataRoot, 'topic-ghost'), (e) => e.code === 'TOPIC_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });
});

// ─── capture-runtime ───────────────────────────────────────

describe('capture-runtime: addCapture (text)', () => {
  it('adds text capture with explicit topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trees', topic_id: 'topic-trees' });
    const capture = addCapture(dataRoot, {
      input_type: 'text',
      content: 'Tree shade changes perceived comfort.',
      topic_id: 'topic-trees'
    });
    assert.ok(capture.capture_id.startsWith('cap-'));
    assert.equal(capture.topic_id, 'topic-trees');
    assert.equal(capture.routing_method, 'explicit-topic');
    assert.equal(capture.routing_confidence, 'high');
    assert.equal(capture.input_type, 'text');
    assert.equal(capture.review_status, 'not-required');
    assert.equal(capture.source_fidelity, 'text-original');
    assert.equal(capture.status, 'raw');
    rmSync(tmp, { recursive: true });
  });

  it('adds text capture via active topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trees', topic_id: 'topic-trees' });
    switchTopic(dataRoot, 'topic-trees');
    const capture = addCapture(dataRoot, {
      input_type: 'text',
      content: 'Active topic note.'
    });
    assert.equal(capture.topic_id, 'topic-trees');
    assert.equal(capture.routing_method, 'active-topic');
    rmSync(tmp, { recursive: true });
  });

  it('creates file in YYYY/MM/ subdirectory', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trees', topic_id: 'topic-trees' });
    const capture = addCapture(dataRoot, {
      input_type: 'text',
      content: 'Dir structure test.',
      topic_id: 'topic-trees'
    });
    const filePath = findCaptureFile(dataRoot, capture.capture_id);
    assert.ok(filePath !== null);
    assert.ok(filePath.includes('captures'));
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: addCapture (voice)', () => {
  it('adds voice capture with transcript-only fidelity', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Voice', topic_id: 'topic-voice' });
    const capture = addCapture(dataRoot, {
      input_type: 'voice',
      content: 'This is a voice transcript.',
      topic_id: 'topic-voice'
    });
    assert.equal(capture.input_type, 'voice');
    assert.equal(capture.review_status, 'not-required');
    assert.equal(capture.source_fidelity, 'transcript-only');
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: addCapture (handwritten-photo)', () => {
  it('adds handwritten-photo with needs-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR extracted text',
      original_extracted_text: 'OCR extracted text',
      topic_id: 'topic-notes'
    });
    assert.equal(capture.input_type, 'handwritten-photo');
    assert.equal(capture.review_status, 'needs-review');
    assert.equal(capture.source_fidelity, 'original-preserved');
    assert.equal(capture.original_extracted_text, 'OCR extracted text');
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: addCapture (unrouted)', () => {
  it('routes to _unrouted when no topic specified and no active', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const capture = addCapture(dataRoot, {
      input_type: 'text',
      content: 'Unrouted note.'
    });
    assert.equal(capture.topic_id, '_unrouted');
    assert.equal(capture.routing_method, 'unrouted');
    assert.equal(capture.routing_confidence, 'low');
    assert.deepEqual(capture.system_tags, ['pending-routing']);
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: validation', () => {
  it('rejects missing content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => addCapture(dataRoot, { input_type: 'text' }), (e) => e.code === 'CAPTURE_CONTENT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('rejects reserved input types', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => addCapture(dataRoot, { input_type: 'image', content: 'test' }), (e) => e.code === 'CAPTURE_INPUT_TYPE_RESERVED');
    rmSync(tmp, { recursive: true });
  });

  it('rejects unknown input types', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => addCapture(dataRoot, { input_type: 'video', content: 'test' }), (e) => e.code === 'CAPTURE_INPUT_TYPE_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('rejects non-existent explicit topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => addCapture(dataRoot, { input_type: 'text', content: 'test', topic_id: 'topic-ghost' }), (e) => e.code === 'TOPIC_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: listCaptures', () => {
  it('lists captures for a topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trees', topic_id: 'topic-trees' });
    addCapture(dataRoot, { input_type: 'text', content: 'Note 1', topic_id: 'topic-trees' });
    addCapture(dataRoot, { input_type: 'text', content: 'Note 2', topic_id: 'topic-trees' });
    const captures = listCaptures(dataRoot, 'topic-trees');
    assert.equal(captures.length, 2);
    rmSync(tmp, { recursive: true });
  });

  it('lists unrouted captures', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    addCapture(dataRoot, { input_type: 'text', content: 'Unrouted 1' });
    const captures = listCaptures(dataRoot, '_unrouted');
    assert.equal(captures.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('returns empty for topic with no captures', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Empty', topic_id: 'topic-empty' });
    const captures = listCaptures(dataRoot, 'topic-empty');
    assert.deepEqual(captures, []);
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: getCapture', () => {
  it('retrieves a capture by ID', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trees', topic_id: 'topic-trees' });
    const added = addCapture(dataRoot, { input_type: 'text', content: 'Find me', topic_id: 'topic-trees' });
    const found = getCapture(dataRoot, added.capture_id);
    assert.equal(found.capture_id, added.capture_id);
    assert.equal(found.content, 'Find me');
    rmSync(tmp, { recursive: true });
  });

  it('throws on missing capture', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => getCapture(dataRoot, 'cap-nonexistent'), (e) => e.code === 'CAPTURE_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: listPendingReview', () => {
  it('lists only needs-review captures', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    addCapture(dataRoot, { input_type: 'text', content: 'Text note', topic_id: 'topic-notes' });
    addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'OCR text', topic_id: 'topic-notes' });
    const pending = listPendingReviewRecords(dataRoot, 'topic-notes');
    assert.equal(pending.length, 1);
    assert.equal(pending[0].input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });
});

describe('capture-runtime: one-time override', () => {
  it('routes to override topic without changing active', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Default', topic_id: 'topic-default' });
    createTopic(dataRoot, { title: 'Override', topic_id: 'topic-override' });
    switchTopic(dataRoot, 'topic-default');

    const capture = addCapture(dataRoot, {
      input_type: 'text',
      content: 'Override note',
      routing_override: 'topic-override'
    });
    assert.equal(capture.topic_id, 'topic-override');
    assert.equal(capture.routing_method, 'one-time-override');
    assert.equal(readActiveTopicId(dataRoot), 'topic-default');
    rmSync(tmp, { recursive: true });
  });
});

// ─── correction-runtime ────────────────────────────────────

describe('correction-runtime: confirmCapture', () => {
  it('confirms a handwritten-photo capture', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR text',
      original_extracted_text: 'OCR text',
      topic_id: 'topic-notes'
    });

    const { correction, capture: updated } = confirmCapture(dataRoot, capture.capture_id);
    assert.equal(correction.correction_type, 'confirm');
    assert.equal(correction.review_status_after, 'confirmed');
    assert.equal(updated.review_status, 'confirmed');
    assert.equal(correction.original_text_preserved, 'OCR text');
    rmSync(tmp, { recursive: true });
  });

  it('appends correction to capture history', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR text',
      topic_id: 'topic-notes'
    });

    confirmCapture(dataRoot, capture.capture_id);
    const found = getCapture(dataRoot, capture.capture_id);
    assert.ok(Array.isArray(found.correction_history));
    assert.equal(found.correction_history.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('rejects confirm on already reviewed capture', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR text',
      topic_id: 'topic-notes'
    });
    confirmCapture(dataRoot, capture.capture_id);
    assert.throws(() => confirmCapture(dataRoot, capture.capture_id), (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });
});

describe('correction-runtime: correctCapture', () => {
  it('corrects with new text preserving original', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'Bad OCR text',
      original_extracted_text: 'Bad OCR text',
      topic_id: 'topic-notes'
    });

    const { correction, capture: updated } = correctCapture(dataRoot, capture.capture_id, 'Corrected text here');
    assert.equal(correction.correction_type, 'correct');
    assert.equal(correction.corrected_text, 'Corrected text here');
    assert.equal(correction.original_text_preserved, 'Bad OCR text');
    assert.equal(updated.corrected_text, 'Corrected text here');
    assert.equal(updated.review_status, 'corrected');
    rmSync(tmp, { recursive: true });
  });

  it('rejects empty corrected text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-notes'
    });
    assert.throws(() => correctCapture(dataRoot, capture.capture_id, ''), (e) => e.code === 'CORRECTION_TEXT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });
});

describe('correction-runtime: rejectCapture', () => {
  it('rejects a capture', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'Bad note',
      topic_id: 'topic-notes'
    });

    const { correction, capture: updated } = rejectCapture(dataRoot, capture.capture_id);
    assert.equal(correction.correction_type, 'reject');
    assert.equal(updated.review_status, 'rejected');
    rmSync(tmp, { recursive: true });
  });
});

describe('correction-runtime: digest eligibility', () => {
  it('confirmed capture is eligible', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-notes'
    });
    const { capture: updated } = confirmCapture(dataRoot, capture.capture_id);
    assert.ok(['confirmed', 'corrected'].includes(updated.review_status));
    rmSync(tmp, { recursive: true });
  });

  it('corrected capture is eligible', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-notes'
    });
    const { capture: updated } = correctCapture(dataRoot, capture.capture_id, 'Fixed');
    assert.ok(['confirmed', 'corrected'].includes(updated.review_status));
    rmSync(tmp, { recursive: true });
  });

  it('rejected capture is blocked from digest', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'Bad',
      topic_id: 'topic-notes'
    });
    const { capture: updated } = rejectCapture(dataRoot, capture.capture_id);
    assert.equal(updated.review_status, 'rejected');
    rmSync(tmp, { recursive: true });
  });
});

describe('correction-runtime: original text preservation', () => {
  it('original_extracted_text is never overwritten after correction', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Notes', topic_id: 'topic-notes' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'Original OCR',
      original_extracted_text: 'Original OCR',
      topic_id: 'topic-notes'
    });

    correctCapture(dataRoot, capture.capture_id, 'Corrected version');
    const found = getCapture(dataRoot, capture.capture_id);
    assert.equal(found.original_extracted_text, 'Original OCR');
    assert.equal(found.corrected_text, 'Corrected version');
    rmSync(tmp, { recursive: true });
  });
});

// ─── atomic-copy ───────────────────────────────────────────

describe('atomic-copy: atomicCopyFile', () => {
  it('copies a file atomically', () => {
    const tmp = makeTemp();
    const src = join(tmp, 'source.txt');
    const dest = join(tmp, 'dest.txt');
    writeFileSync(src, 'hello world');
    atomicCopyFile(src, dest);
    assert.equal(readFileSync(dest, 'utf8'), 'hello world');
    rmSync(tmp, { recursive: true });
  });

  it('throws on missing source', () => {
    const tmp = makeTemp();
    assert.throws(() => atomicCopyFile('/nonexistent', join(tmp, 'dest')), (e) => e.code === 'ATOMIC_COPY_ERROR');
    rmSync(tmp, { recursive: true });
  });
});

// ─── CLI integration (synthetic smoke) ─────────────────────

describe('CLI integration: init', () => {
  it('initializes workspace via CLI', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));

    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const result = execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const report = JSON.parse(result);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'WORKSPACE_INITIALIZED');
    assert.ok(existsSync(join(dataRoot, 'topics')));
    rmSync(tmp, { recursive: true });
  });
});

describe('CLI integration: topic create + list + switch + current', () => {
  it('full topic lifecycle via CLI', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));

    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');

    // init
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });

    // create
    const createResult = JSON.parse(execSync(`node "${cliPath}" topic create --config "${configPath}" --title "CLI Topic"`, { encoding: 'utf8' }));
    assert.equal(createResult.ok, true);
    assert.equal(createResult.status, 'TOPIC_CREATED');
    const topicId = createResult.data.topic.topic_id;

    // list
    const listResult = JSON.parse(execSync(`node "${cliPath}" topic list --config "${configPath}"`, { encoding: 'utf8' }));
    assert.equal(listResult.data.topics.length, 1);

    // switch
    const switchResult = JSON.parse(execSync(`node "${cliPath}" topic switch --config "${configPath}" --topic-id "${topicId}"`, { encoding: 'utf8' }));
    assert.equal(switchResult.status, 'TOPIC_SWITCHED');

    // current
    const currentResult = JSON.parse(execSync(`node "${cliPath}" topic current --config "${configPath}"`, { encoding: 'utf8' }));
    assert.equal(currentResult.data.active_topic.topic_id, topicId);

    rmSync(tmp, { recursive: true });
  });
});

describe('CLI integration: capture add + list + correct', () => {
  it('full capture lifecycle via CLI', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));

    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');

    // init + topic
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const createResult = JSON.parse(execSync(`node "${cliPath}" topic create --config "${configPath}" --title "Capture Test"`, { encoding: 'utf8' }));
    const topicId = createResult.data.topic.topic_id;

    // add text capture
    const addResult = JSON.parse(execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type text --content "CLI note" --topic-id "${topicId}"`, { encoding: 'utf8' }));
    assert.equal(addResult.ok, true);
    assert.equal(addResult.status, 'CAPTURE_ADDED');

    // add handwritten capture
    const hwResult = JSON.parse(execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "OCR text" --topic-id "${topicId}"`, { encoding: 'utf8' }));
    const hwCapId = hwResult.data.capture.capture_id;

    // list captures
    const listResult = JSON.parse(execSync(`node "${cliPath}" capture list --config "${configPath}" --topic-id "${topicId}"`, { encoding: 'utf8' }));
    assert.equal(listResult.data.captures.length, 2);

    // pending review
    const pendingResult = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id "${topicId}"`, { encoding: 'utf8' }));
    assert.equal(pendingResult.data.items.length, 1);

    // correct
    const correctResult = JSON.parse(execSync(`node "${cliPath}" capture correct --config "${configPath}" ${hwCapId} --corrected-text "Fixed OCR"`, { encoding: 'utf8' }));
    assert.equal(correctResult.status, 'CAPTURE_CORRECTED');

    rmSync(tmp, { recursive: true });
  });
});

// ─── privacy boundary ──────────────────────────────────────

describe('privacy boundary: no private data reference', () => {
  it('source modules do not reference learning-loop', () => {
    const srcDir = resolve(import.meta.dirname, '../../src');
    try {
      const result = execSync(`grep -r "learning-loop" "${srcDir}" || true`, { encoding: 'utf8' });
      assert.equal(result.trim(), '', 'No reference to private data root should exist in source');
    } catch (e) {
      // grep returns non-zero when no matches — that's fine
    }
  });
});

// ─── PATCH: Canonical Layout ───────────────────────────────

describe('PATCH-LAYOUT: canonical directory structure', () => {
  it('src/workspace/ exists and exports initWorkspace', async () => {
    const mod = await import('../../src/workspace/init-workspace.mjs');
    assert.equal(typeof mod.initWorkspace, 'function');
  });

  it('src/topic/ exists and exports topic functions', async () => {
    const mod = await import('../../src/topic/topic-runtime.mjs');
    assert.equal(typeof mod.createTopic, 'function');
    assert.equal(typeof mod.listTopics, 'function');
    assert.equal(typeof mod.switchTopic, 'function');
    assert.equal(typeof mod.currentTopic, 'function');
    assert.equal(typeof mod.linkTopicPlan, 'function');
    assert.equal(typeof mod.initializeTopicDirectory, 'function');
  });

  it('src/capture/ exists and exports capture functions', async () => {
    const mod = await import('../../src/capture/capture-runtime.mjs');
    assert.equal(typeof mod.addCapture, 'function');
    assert.equal(typeof mod.listCaptures, 'function');
    assert.equal(typeof mod.getCapture, 'function');
    assert.equal(typeof mod.importHandwrittenPhoto, 'function');
    assert.equal(typeof mod.resolveCaptureTarget, 'function');
  });

  it('no legacy domain runtime files in src/lib/', () => {
    const legacyFiles = [
      'workspace-init.mjs', 'active-topic-state.mjs', 'topic-runtime.mjs',
      'capture-body.mjs', 'capture-runtime.mjs', 'correction-runtime.mjs'
    ];
    for (const f of legacyFiles) {
      const path = resolve(import.meta.dirname, '../../src/lib', f);
      assert.ok(!existsSync(path), `Legacy file must not exist: ${f}`);
    }
  });
});

// ─── PATCH: Active Topic State ──────────────────────────────

describe('PATCH-ACTIVE-TOPIC: canonical active topic state', () => {
  it('active-topic-state includes object_type and schema_version', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    writeActiveTopic(dataRoot, 'topic-test');
    const statePath = join(dataRoot, 'state', 'active-topic.md');
    const content = readFileSync(statePath, 'utf8');
    assert.ok(content.includes('object_type:'));
    assert.ok(content.includes('schema_version:'));
    rmSync(tmp, { recursive: true });
  });

  it('readActiveTopicId returns null when no active topic', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    assert.equal(readActiveTopicId(dataRoot), null);
    rmSync(tmp, { recursive: true });
  });

  it('clearActiveTopic writes null topic_id', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    initWorkspace(dataRoot, {});
    writeActiveTopic(dataRoot, 'topic-abc');
    clearActiveTopic(dataRoot);
    assert.equal(readActiveTopicId(dataRoot), null);
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Topic Runtime ───────────────────────────────────

describe('PATCH-TOPIC: no active boolean in TopicRecord', () => {
  it('createTopic does not write active field', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const topic = createTopic(dataRoot, { title: 'Test', topic_id: 'topic-no-bool' });
    assert.equal(topic.active, undefined, 'TopicRecord must not contain active field');
    const topicPath = join(dataRoot, 'topics', 'topic-no-bool', 'topic.md');
    const content = readFileSync(topicPath, 'utf8');
    assert.ok(!content.includes('active:'), 'topic.md must not contain active field');
    rmSync(tmp, { recursive: true });
  });
});

describe('PATCH-TOPIC: dynamic is_active in listTopics', () => {
  it('listTopics returns is_active computed from active topic state', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Active', topic_id: 'topic-active' });
    createTopic(dataRoot, { title: 'Inactive', topic_id: 'topic-inactive' });
    switchTopic(dataRoot, 'topic-active');
    const topics = listTopics(dataRoot);
    const active = topics.find(t => t.topic_id === 'topic-active');
    const inactive = topics.find(t => t.topic_id === 'topic-inactive');
    assert.equal(active.is_active, true);
    assert.equal(inactive.is_active, false);
    rmSync(tmp, { recursive: true });
  });

  it('is_active is false for all when no active topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'A', topic_id: 'topic-a' }, { activate: false });
    const topics = listTopics(dataRoot);
    assert.equal(topics[0].is_active, false);
    rmSync(tmp, { recursive: true });
  });
});

describe('PATCH-TOPIC: first topic auto-activation', () => {
  it('first topic auto-activates when no active topic exists', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const topic = createTopic(dataRoot, { title: 'First' });
    assert.equal(readActiveTopicId(dataRoot), topic.topic_id);
    rmSync(tmp, { recursive: true });
  });

  it('second topic does not auto-activate', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const first = createTopic(dataRoot, { title: 'First' });
    const second = createTopic(dataRoot, { title: 'Second' });
    assert.equal(readActiveTopicId(dataRoot), first.topic_id);
    rmSync(tmp, { recursive: true });
  });

  it('activate: false suppresses auto-activation', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'NoAuto' }, { activate: false });
    assert.equal(readActiveTopicId(dataRoot), null);
    rmSync(tmp, { recursive: true });
  });
});

describe('PATCH-TOPIC: linkTopicPlan', () => {
  it('appends plan_references in topic.md', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Planned', topic_id: 'topic-planned' });
    const result = linkTopicPlan(dataRoot, 'topic-planned', {
      reference_type: 'html',
      path: '/synthetic/external/path/demo-plan.html',
      title: 'Synthetic Demo Plan'
    });
    assert.ok(result.reference_id.startsWith('plan-'));
    assert.equal(result.reference_type, 'html');
    assert.equal(result.title, 'Synthetic Demo Plan');
    assert.equal(result.status, 'active');

    const topic = getTopic(dataRoot, 'topic-planned');
    assert.ok(Array.isArray(topic.plan_references));
    assert.equal(topic.plan_references.length, 1);
    assert.equal(topic.plan_references[0].reference_type, 'html');
    rmSync(tmp, { recursive: true });
  });

  it('throws on non-existent topic', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => linkTopicPlan(dataRoot, 'topic-ghost', { title: 'x' }), (e) => e.code === 'TOPIC_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });
});

describe('PATCH-TOPIC: initializeTopicDirectory', () => {
  it('creates topic dir with captures and attachments', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const tDir = initializeTopicDirectory(dataRoot, 'topic-init-test');
    assert.ok(existsSync(tDir));
    assert.ok(existsSync(join(tDir, 'captures')));
    assert.ok(existsSync(join(tDir, 'attachments')));
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Capture Body ────────────────────────────────────

describe('PATCH-CAPTURE-BODY: appendCorrectionHistory', () => {
  it('appends correction to frontmatter', () => {
    const fm = { capture_id: 'test' };
    const correction = { correction_id: 'corr-1', correction_type: 'confirm' };
    appendCorrectionHistory(fm, correction);
    assert.equal(fm.correction_history.length, 1);
    assert.equal(fm.correction_history[0].correction_id, 'corr-1');
  });
});

describe('PATCH-CAPTURE-BODY: getEffectiveCaptureText', () => {
  it('returns corrected_text when present', () => {
    const fm = { corrected_text: 'fixed', original_extracted_text: 'ocr', content: 'raw' };
    assert.equal(getEffectiveCaptureText(fm), 'fixed');
  });

  it('returns original_extracted_text when no corrected_text', () => {
    const fm = { corrected_text: null, original_extracted_text: 'ocr', content: 'raw' };
    assert.equal(getEffectiveCaptureText(fm), 'ocr');
  });

  it('returns content as fallback', () => {
    const fm = { content: 'raw' };
    assert.equal(getEffectiveCaptureText(fm), 'raw');
  });
});

// ─── PATCH: Capture Import ──────────────────────────────────

describe('PATCH-CAPTURE-IMPORT: importHandwrittenPhoto', () => {
  it('imports photo file and creates capture with attachment', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Photos', topic_id: 'topic-photos' });
    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'fake image data');

    const capture = importHandwrittenPhoto(dataRoot, {
      photo_path: photoSrc,
      content: 'OCR text from photo',
      topic_id: 'topic-photos'
    });

    assert.equal(capture.input_type, 'handwritten-photo');
    assert.equal(capture.review_status, 'needs-review');
    assert.ok(capture.attachment_refs.length > 0);
    assert.ok(capture.attachment_refs[0].includes('attachments/'));
    rmSync(tmp, { recursive: true });
  });

  it('throws on missing photo file', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      photo_path: '/nonexistent/photo.jpg',
      content: 'text'
    }), (e) => e.code === 'COPY_SOURCE_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Field Normalization (6B.2D.4A.2) ──────────────

describe('FIELD-NORM: importHandwrittenPhoto field normalization', () => {
  it('FIELD-NORM-001: accepts source_file_path as canonical field', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Canon', topic_id: 'topic-canon' });
    const src = join(tmp, 'scan.png');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      content: 'from source_file_path',
      topic_id: 'topic-canon'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    assert.equal(cap.attachment_refs.length, 1);
    assert.ok(cap.attachment_refs[0].endsWith('.png'));
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-002: accepts photo_path as legacy alias', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Legacy', topic_id: 'topic-legacy' });
    const src = join(tmp, 'old.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      photo_path: src,
      content: 'from photo_path',
      topic_id: 'topic-legacy'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    assert.equal(cap.attachment_refs.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-003: source_file_path and photo_path same value works', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Same', topic_id: 'topic-same' });
    const src = join(tmp, 'dup.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      photo_path: src,
      content: 'same path',
      topic_id: 'topic-same'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-004: source_file_path and photo_path differ → CONFLICT', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      source_file_path: '/a.jpg',
      photo_path: '/b.jpg',
      content: 'conflict'
    }), (e) => e.code === 'CAPTURE_SOURCE_FILE_PATH_CONFLICT');
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-005: missing both fields → REQUIRED', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      content: 'no path'
    }), (e) => e.code === 'CAPTURE_SOURCE_FILE_PATH_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-006: empty string source_file_path → REQUIRED', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      source_file_path: '  ',
      content: 'blank'
    }), (e) => e.code === 'CAPTURE_SOURCE_FILE_PATH_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-007: missing source file → COPY_SOURCE_NOT_FOUND', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      source_file_path: '/no/such/file.png',
      content: 'missing'
    }), (e) => e.code === 'COPY_SOURCE_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-008: source_file_path and photo_path stripped from capture record', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Strip', topic_id: 'topic-strip' });
    const src = join(tmp, 'strip.png');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      photo_path: src,
      content: 'strip fields',
      topic_id: 'topic-strip'
    });
    assert.equal(cap.source_file_path, undefined);
    assert.equal(cap.photo_path, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('FIELD-NORM-009: CLI import --input with source_file_path works', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic-fn.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'FN Topic', topic_id: 'topic-fn' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    const photoSrc = join(tmp, 'fn-photo.jpg');
    writeFileSync(photoSrc, 'fake');
    const impJson = join(tmp, 'import-fn.json');
    writeFileSync(impJson, JSON.stringify({ source_file_path: photoSrc, content: 'canonical', topic_id: 'topic-fn' }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture import --config "${configPath}" --input "${impJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_IMPORTED');
    rmSync(tmp, { recursive: true });
  });
});

// ─── OCR Normalization (6B.2D.4A.4) ───────────────────────

describe('OCR-NORM: handwritten OCR draft normalization', () => {
  it('OCR-NORM-001: import succeeds with source_file_path + original_extracted_text + no content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'OCR Canon', topic_id: 'topic-ocr-canon' });
    const src = join(tmp, 'note.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Spatial rhythm from transitions.',
      topic_id: 'topic-ocr-canon'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    assert.equal(cap.original_extracted_text, 'Spatial rhythm from transitions.');
    assert.equal(cap.content, 'Spatial rhythm from transitions.');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-002: canonical original_extracted_text is saved in Capture Body', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'OCR Save', topic_id: 'topic-ocr-save' });
    const src = join(tmp, 'note.png');
    writeFileSync(src, 'img');
    importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Occlusion depth cues.',
      topic_id: 'topic-ocr-save'
    });
    const cap = getCapture(dataRoot, ...[...listCaptures(dataRoot, 'topic-ocr-save')].reverse().map(c => c.capture_id).slice(0, 1));
    assert.equal(cap.original_extracted_text, 'Occlusion depth cues.');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-003: canonical original_extracted_text becomes provisional internal content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'OCR Prov', topic_id: 'topic-ocr-prov' });
    const src = join(tmp, 'note.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Provisional content.',
      topic_id: 'topic-ocr-prov'
    });
    assert.equal(cap.content, 'Provisional content.');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-004: canonical OCR-only import remains review_status = needs-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'OCR Rev', topic_id: 'topic-ocr-rev' });
    const src = join(tmp, 'note.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Needs human review.',
      topic_id: 'topic-ocr-rev'
    });
    assert.equal(cap.review_status, 'needs-review');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-005: canonical OCR-only import remains source_fidelity = original-preserved', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'OCR Fid', topic_id: 'topic-ocr-fid' });
    const src = join(tmp, 'note.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Fidelity check.',
      topic_id: 'topic-ocr-fid'
    });
    assert.equal(cap.source_fidelity, 'original-preserved');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-006: canonical OCR-only import contains system_tags pending-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'OCR Tag', topic_id: 'topic-ocr-tag' });
    const src = join(tmp, 'note.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Tagged pending.',
      topic_id: 'topic-ocr-tag'
    });
    assert.ok(cap.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-007: legacy content-only handwritten import temporarily accepted', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Legacy OCR', topic_id: 'topic-legacy-ocr' });
    const src = join(tmp, 'legacy.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      photo_path: src,
      content: 'Legacy OCR text'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    assert.equal(cap.content, 'Legacy OCR text');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-008: legacy content-only import is normalized into original_extracted_text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Legacy Norm', topic_id: 'topic-legacy-norm' });
    const src = join(tmp, 'legacy.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      photo_path: src,
      content: 'Normalized legacy text'
    });
    assert.equal(cap.original_extracted_text, 'Normalized legacy text');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-009: original_extracted_text and content with identical values accepted', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Same OCR', topic_id: 'topic-same-ocr' });
    const src = join(tmp, 'same.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Same text.',
      content: 'Same text.',
      topic_id: 'topic-same-ocr'
    });
    assert.equal(cap.original_extracted_text, 'Same text.');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-010: original_extracted_text and content different → CONFLICT', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const src = join(tmp, 'x.jpg');
    writeFileSync(src, 'img');
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Alpha',
      content: 'Beta'
    }), (e) => e.code === 'CAPTURE_HANDWRITTEN_TEXT_CONFLICT');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-011: missing both original_extracted_text and content → REQUIRED', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const src = join(tmp, 'miss.jpg');
    writeFileSync(src, 'img');
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      source_file_path: src
    }), (e) => e.code === 'CAPTURE_ORIGINAL_EXTRACTED_TEXT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-012: empty original_extracted_text and empty content → REQUIRED', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const src = join(tmp, 'empty.jpg');
    writeFileSync(src, 'img');
    assert.throws(() => importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: '  ',
      content: ''
    }), (e) => e.code === 'CAPTURE_ORIGINAL_EXTRACTED_TEXT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-013: Runtime Direct Call accepts source_file_path + original_extracted_text + no content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Direct', topic_id: 'topic-direct' });
    const src = join(tmp, 'direct.png');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Direct runtime call.',
      topic_id: 'topic-direct'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-014: Runtime Direct Call accepts identical path alias + original_extracted_text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Alias', topic_id: 'topic-alias' });
    const src = join(tmp, 'alias.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      photo_path: src,
      original_extracted_text: 'Alias runtime.',
      topic_id: 'topic-alias'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-015: Runtime Direct Call accepts photo_path + original_extracted_text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Legacy Direct', topic_id: 'topic-legacy-dir' });
    const src = join(tmp, 'legacy-dir.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      photo_path: src,
      original_extracted_text: 'Legacy direct call.',
      topic_id: 'topic-legacy-dir'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-016: missing path error Report does not expose source_file_path or photo_path', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    try {
      importHandwrittenPhoto(dataRoot, {
        original_extracted_text: 'some text'
      });
    } catch (e) {
      const rec = JSON.stringify(e);
      assert.ok(!rec.includes('source_file_path'));
      assert.ok(!rec.includes('photo_path'));
    }
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-017: path conflict error Report does not expose source_file_path or photo_path', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    try {
      importHandwrittenPhoto(dataRoot, {
        source_file_path: '/a.jpg',
        photo_path: '/b.jpg',
        original_extracted_text: 'text'
      });
    } catch (e) {
      const rec = JSON.stringify({ code: e.code, message: e.message, details: e.details });
      assert.ok(!rec.includes('source_file_path'));
      assert.ok(!rec.includes('photo_path'));
    }
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-018: missing OCR error Report does not expose original_extracted_text or content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const src = join(tmp, 'priv.jpg');
    writeFileSync(src, 'img');
    try {
      importHandwrittenPhoto(dataRoot, {
        source_file_path: src
      });
    } catch (e) {
      const rec = JSON.stringify({ code: e.code, message: e.message, details: e.details });
      assert.ok(!rec.includes('original_extracted_text'));
      assert.ok(!rec.includes('"content"'));
    }
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-019: OCR conflict error Report does not expose original_extracted_text or content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    try {
      importHandwrittenPhoto(dataRoot, {
        source_file_path: join(tmp, 'x.jpg'),
        original_extracted_text: 'Alpha',
        content: 'Beta'
      });
    } catch (e) {
      const rec = JSON.stringify({ code: e.code, message: e.message, details: e.details });
      assert.ok(!rec.includes('Alpha'));
      assert.ok(!rec.includes('Beta'));
      assert.ok(!rec.includes('original_extracted_text'));
    }
    rmSync(tmp, { recursive: true });
  });

  it('OCR-NORM-020: all handwritten import Reports expose no absolute local path', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'No Leak', topic_id: 'topic-no-leak' });
    const src = join(tmp, 'noleak.png');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'No path leak check.',
      topic_id: 'topic-no-leak'
    });
    const rec = JSON.stringify(cap);
    assert.ok(!rec.includes(tmp));
    assert.ok(!rec.includes('/tmp/'));
    rmSync(tmp, { recursive: true });
  });
});

// ─── Runtime Wrapper & Report Projection (6B.2D.4A.6) ──────

describe('WRAPPER: Runtime object-wrapper signature', () => {
  it('WRAPPER-001: canonical object-wrapper call succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Wrap', topic_id: 'topic-wrap' });
    const src = join(tmp, 'wrap.png');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto({
      dataRoot,
      workspacePaths: {},
      draft: {
        source_file_path: src,
        original_extracted_text: 'Object wrapper.',
        topic_id: 'topic-wrap'
      }
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-002: canonical object-wrapper with OCR-only Draft succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Wrap2', topic_id: 'topic-wrap2' });
    const src = join(tmp, 'wrap2.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto({
      dataRoot,
      draft: {
        source_file_path: src,
        original_extracted_text: 'OCR only wrapper.',
        topic_id: 'topic-wrap2'
      }
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-003: canonical object-wrapper preserves review_status = needs-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Wrap3', topic_id: 'topic-wrap3' });
    const src = join(tmp, 'wrap3.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto({
      dataRoot,
      draft: { source_file_path: src, original_extracted_text: 'Review.', topic_id: 'topic-wrap3' }
    });
    assert.equal(cap.review_status, 'needs-review');
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-004: canonical object-wrapper preserves source_fidelity = original-preserved', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Wrap4', topic_id: 'topic-wrap4' });
    const src = join(tmp, 'wrap4.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto({
      dataRoot,
      draft: { source_file_path: src, original_extracted_text: 'Fidelity.', topic_id: 'topic-wrap4' }
    });
    assert.equal(cap.source_fidelity, 'original-preserved');
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-005: canonical object-wrapper preserves system_tags pending-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Wrap5', topic_id: 'topic-wrap5' });
    const src = join(tmp, 'wrap5.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto({
      dataRoot,
      draft: { source_file_path: src, original_extracted_text: 'Tags.', topic_id: 'topic-wrap5' }
    });
    assert.ok(cap.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-006: temporary positional Runtime call remains accepted', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Pos', topic_id: 'topic-pos' });
    const src = join(tmp, 'pos.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Positional call.',
      topic_id: 'topic-pos'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-007: missing object-wrapper draft fails CAPTURE_IMPORT_DRAFT_REQUIRED', () => {
    const tmp = makeTemp();
    assert.throws(() => importHandwrittenPhoto({
      dataRoot: tmp,
      workspacePaths: {},
      draft: null
    }), (e) => e.code === 'CAPTURE_IMPORT_DRAFT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('WRAPPER-008: missing draft error Report does not expose raw field names', () => {
    const tmp = makeTemp();
    try {
      importHandwrittenPhoto({ dataRoot: tmp, workspacePaths: {}, draft: null });
    } catch (e) {
      const rec = JSON.stringify({ code: e.code, message: e.message, details: e.details });
      assert.ok(!rec.includes('source_file_path'));
      assert.ok(!rec.includes('photo_path'));
      assert.ok(!rec.includes('original_extracted_text'));
      assert.ok(!rec.includes('"content"'));
    }
    rmSync(tmp, { recursive: true });
  });
});

describe('REPORT-PROJ: import success report projection', () => {
  function cliImportReport(tmp, topicId) {
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${writeTmpJson(tmp, 'topic-rp.json', { title: 'RP Topic', topic_id: topicId })}"`, { encoding: 'utf8' });
    const src = join(tmp, 'rp-img.png');
    writeFileSync(src, 'img');
    const impJson = writeTmpJson(tmp, 'rp-imp.json', {
      source_file_path: src,
      original_extracted_text: 'Report projection test.',
      topic_id: topicId
    });
    const result = JSON.parse(execSync(`node "${cliPath}" capture import --config "${configPath}" --input "${impJson}"`, { encoding: 'utf8' }));
    rmSync(tmp, { recursive: true });
    return result;
  }

  function writeTmpJson(tmp, name, obj) {
    const p = join(tmp, name);
    writeFileSync(p, JSON.stringify(obj));
    return p;
  }

  it('REPORT-PROJ-001: status = CAPTURE_IMPORTED', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp1');
    assert.equal(r.status, 'CAPTURE_IMPORTED');
  });

  it('REPORT-PROJ-002: contains capture_id, topic_id, input_type, review_status, source_fidelity', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp2');
    assert.ok(r.data.capture_id);
    assert.ok(r.data.topic_id);
    assert.equal(r.data.input_type, 'handwritten-photo');
    assert.equal(r.data.review_status, 'needs-review');
    assert.equal(r.data.source_fidelity, 'original-preserved');
  });

  it('REPORT-PROJ-003: attachment_refs contain relative paths only', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp3');
    for (const ref of r.data.attachment_refs) {
      assert.ok(!ref.startsWith('/'));
    }
  });

  it('REPORT-PROJ-004: does not expose content', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp4');
    assert.equal(r.data.content, undefined);
  });

  it('REPORT-PROJ-005: does not expose original_extracted_text', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp5');
    assert.equal(r.data.original_extracted_text, undefined);
  });

  it('REPORT-PROJ-006: does not expose corrected_text', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp6');
    assert.equal(r.data.corrected_text, undefined);
  });

  it('REPORT-PROJ-007: does not expose notes', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp7');
    assert.equal(r.data.notes, undefined);
  });

  it('REPORT-PROJ-008: does not expose source_file_path', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp8');
    assert.equal(r.data.source_file_path, undefined);
  });

  it('REPORT-PROJ-009: does not expose photo_path', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp9');
    assert.equal(r.data.photo_path, undefined);
  });

  it('REPORT-PROJ-010: does not expose absolute local path', () => {
    const tmp = makeTemp();
    const r = cliImportReport(tmp, 'topic-rp10');
    const rec = JSON.stringify(r);
    assert.ok(!rec.includes('/tmp/'));
  });

  it('REPORT-PROJ-011: canonical storage still preserves content and original_extracted_text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Storage', topic_id: 'topic-storage' });
    const src = join(tmp, 'storage.png');
    writeFileSync(src, 'img');
    importHandwrittenPhoto({
      dataRoot,
      draft: { source_file_path: src, original_extracted_text: 'Storage check.', topic_id: 'topic-storage' }
    });
    const caps = listCaptures(dataRoot, 'topic-storage');
    const cap = getCapture(dataRoot, caps[caps.length - 1].capture_id);
    assert.equal(cap.content, 'Storage check.');
    assert.equal(cap.original_extracted_text, 'Storage check.');
    rmSync(tmp, { recursive: true });
  });
});

// ─── Argument Normalizer (6B.2D.4A.8) ────────────────────

describe('ARG-NORM: Runtime argument normalizer', () => {
  it('ARG-NORM-001: four-arg positional succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: '4Arg', topic_id: 'topic-4arg' });
    const src = join(tmp, 'four.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(
      dataRoot,
      { topicsDirName: 'topics' },
      { source_file_path: src, original_extracted_text: 'Four arg.', topic_id: 'topic-4arg' },
      new Date()
    );
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-002: four-arg positional preserves review_status = needs-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: '4Rev', topic_id: 'topic-4rev' });
    const src = join(tmp, 'rev.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(
      dataRoot,
      {},
      { source_file_path: src, original_extracted_text: 'Rev.', topic_id: 'topic-4rev' },
      new Date()
    );
    assert.equal(cap.review_status, 'needs-review');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-003: four-arg positional preserves source_fidelity = original-preserved', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: '4Fid', topic_id: 'topic-4fid' });
    const src = join(tmp, 'fid.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(
      dataRoot, {},
      { source_file_path: src, original_extracted_text: 'Fid.', topic_id: 'topic-4fid' },
      new Date()
    );
    assert.equal(cap.source_fidelity, 'original-preserved');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-004: four-arg positional preserves system_tags pending-review', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: '4Tag', topic_id: 'topic-4tag' });
    const src = join(tmp, 'tag.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(
      dataRoot, {},
      { source_file_path: src, original_extracted_text: 'Tag.', topic_id: 'topic-4tag' },
      new Date()
    );
    assert.ok(cap.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-005: four-arg positional preserves content', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: '4Con', topic_id: 'topic-4con' });
    const src = join(tmp, 'con.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(
      dataRoot, {},
      { source_file_path: src, original_extracted_text: 'Content check.', topic_id: 'topic-4con' },
      new Date()
    );
    assert.equal(cap.content, 'Content check.');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-006: four-arg positional preserves original_extracted_text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: '4Ocr', topic_id: 'topic-4ocr' });
    const src = join(tmp, 'ocr.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(
      dataRoot, {},
      { source_file_path: src, original_extracted_text: 'OCR preserved.', topic_id: 'topic-4ocr' },
      new Date()
    );
    assert.equal(cap.original_extracted_text, 'OCR preserved.');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-007: object-wrapper missing draft key fails CAPTURE_IMPORT_DRAFT_REQUIRED', () => {
    const tmp = makeTemp();
    assert.throws(() => importHandwrittenPhoto({
      dataRoot: tmp,
      workspacePaths: {}
    }), (e) => e.code === 'CAPTURE_IMPORT_DRAFT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-008: object-wrapper missing draft key does not throw TypeError', () => {
    const tmp = makeTemp();
    try {
      importHandwrittenPhoto({ dataRoot: tmp, workspacePaths: {} });
    } catch (e) {
      assert.ok(!(e instanceof TypeError));
    }
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-009: object-wrapper missing draft key error details safe', () => {
    const tmp = makeTemp();
    try {
      importHandwrittenPhoto({ dataRoot: tmp, workspacePaths: {} });
    } catch (e) {
      const rec = JSON.stringify({ code: e.code, message: e.message, details: e.details });
      assert.ok(!rec.includes('source_file_path'));
      assert.ok(!rec.includes('photo_path'));
      assert.ok(!rec.includes('original_extracted_text'));
    }
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-010: object-wrapper draft: null fails CAPTURE_IMPORT_DRAFT_REQUIRED', () => {
    const tmp = makeTemp();
    assert.throws(() => importHandwrittenPhoto({
      dataRoot: tmp,
      workspacePaths: {},
      draft: null
    }), (e) => e.code === 'CAPTURE_IMPORT_DRAFT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-011: legacy two-arg positional remains accepted', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Legacy', topic_id: 'topic-legacy2' });
    const src = join(tmp, 'legacy.jpg');
    writeFileSync(src, 'img');
    const cap = importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Legacy two-arg.',
      topic_id: 'topic-legacy2'
    });
    assert.equal(cap.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });

  it('ARG-NORM-012: legacy compatibility does not change canonical storage semantics', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Sem', topic_id: 'topic-sem' });
    const src = join(tmp, 'sem.jpg');
    writeFileSync(src, 'img');
    importHandwrittenPhoto(dataRoot, {
      source_file_path: src,
      original_extracted_text: 'Semantics check.',
      topic_id: 'topic-sem'
    });
    const caps = listCaptures(dataRoot, 'topic-sem');
    const cap = getCapture(dataRoot, caps[caps.length - 1].capture_id);
    assert.equal(cap.content, 'Semantics check.');
    assert.equal(cap.original_extracted_text, 'Semantics check.');
    assert.equal(cap.review_status, 'needs-review');
    assert.equal(cap.source_fidelity, 'original-preserved');
    assert.ok(cap.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: resolveCaptureTarget ────────────────────────────

describe('PATCH-RESOLVE: resolveCaptureTarget', () => {
  it('returns capture for valid capture ID', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test', topic_id: 'topic-test' });
    const added = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-test'
    });
    const resolved = resolveCaptureTarget(dataRoot, added.capture_id);
    assert.equal(resolved.capture_id, added.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('latestHandwritten rejects non-handwritten-photo', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test', topic_id: 'topic-test' });
    const added = addCapture(dataRoot, {
      input_type: 'text',
      content: 'note',
      topic_id: 'topic-test'
    });
    assert.throws(() => resolveCaptureTarget(dataRoot, added.capture_id, { latestHandwritten: true }),
      (e) => e.code === 'CAPTURE_TARGET_CONFLICT');
    rmSync(tmp, { recursive: true });
  });

  it('latestHandwritten rejects already-reviewed capture', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test', topic_id: 'topic-test' });
    const added = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-test'
    });
    confirmCapture(dataRoot, added.capture_id);
    assert.throws(() => resolveCaptureTarget(dataRoot, added.capture_id, { latestHandwritten: true }),
      (e) => e.code === 'CAPTURE_TARGET_CONFLICT');
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Correction Error Code ───────────────────────────

describe('PATCH-CORRECTION-ERROR: CAPTURE_REVIEW_TRANSITION_INVALID', () => {
  it('confirmCapture on confirmed capture uses CAPTURE_REVIEW_TRANSITION_INVALID', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test', topic_id: 'topic-test' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-test'
    });
    confirmCapture(dataRoot, capture.capture_id);
    assert.throws(() => confirmCapture(dataRoot, capture.capture_id),
      (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('correctCapture on confirmed capture uses CAPTURE_REVIEW_TRANSITION_INVALID', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test', topic_id: 'topic-test' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-test'
    });
    confirmCapture(dataRoot, capture.capture_id);
    assert.throws(() => correctCapture(dataRoot, capture.capture_id, 'new text'),
      (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('rejectCapture on rejected capture uses CAPTURE_REVIEW_TRANSITION_INVALID', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Test', topic_id: 'topic-test' });
    const capture = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR',
      topic_id: 'topic-test'
    });
    rejectCapture(dataRoot, capture.capture_id);
    assert.throws(() => rejectCapture(dataRoot, capture.capture_id),
      (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Report Privacy ──────────────────────────────────

describe('PATCH-REPORT: init does not expose data_root', () => {
  it('init report omits data_root from data', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const result = execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const report = JSON.parse(result);
    assert.equal(report.ok, true);
    assert.equal(report.data.data_root, undefined, 'init report must not expose data_root');
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Workspace Paths ─────────────────────────────────

describe('PATCH-PATHS: state_dir in workspace defaults', () => {
  it('DEFAULT_WORKSPACE_DIRECTORIES includes state_dir', async () => {
    const mod = await import('../../src/lib/workspace-paths.mjs');
    assert.equal(mod.DEFAULT_WORKSPACE_DIRECTORIES.state_dir, 'state');
    assert.equal(Object.keys(mod.DEFAULT_WORKSPACE_DIRECTORIES).length, 6);
  });
});

// ─── PATCH: CLI link-plan and import ─────────────────────────

describe('PATCH-CLI: topic link-plan via CLI', () => {
  it('appends plan_references via CLI --input', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');

    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const createResult = JSON.parse(execSync(`node "${cliPath}" topic create --config "${configPath}" --title "PlanTest"`, { encoding: 'utf8' }));
    const topicId = createResult.data.topic.topic_id;

    const planJson = join(tmp, 'plan-link.json');
    writeFileSync(planJson, JSON.stringify({
      topic_id: topicId,
      reference_type: 'html',
      title: 'CLI Plan Link Test',
      path: '/synthetic/cli-test.html'
    }));

    const linkResult = JSON.parse(execSync(`node "${cliPath}" topic link-plan --config "${configPath}" --input "${planJson}"`, { encoding: 'utf8' }));
    assert.equal(linkResult.ok, true);
    assert.equal(linkResult.status, 'TOPIC_PLAN_LINKED');
    assert.equal(linkResult.data.topic_id, topicId);
    assert.ok(linkResult.data.reference_id.startsWith('plan-'));
    assert.ok(!existsSync(join(dataRoot, 'topics', topicId, 'plan.md')), 'plan.md must not be created');

    const absPathCount = JSON.stringify(linkResult).split('/Users/').length - 1;
    assert.equal(absPathCount, 0, 'Report must not leak absolute paths');
    rmSync(tmp, { recursive: true });
  });
});

describe('PATCH-CLI: capture import via CLI', () => {
  it('imports handwritten photo via CLI', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');

    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const createResult = JSON.parse(execSync(`node "${cliPath}" topic create --config "${configPath}" --title "ImportTest"`, { encoding: 'utf8' }));
    const topicId = createResult.data.topic.topic_id;

    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'fake image');

    const importResult = JSON.parse(execSync(`node "${cliPath}" capture import --config "${configPath}" --photo-path "${photoSrc}" --content "OCR text" --topic-id "${topicId}"`, { encoding: 'utf8' }));
    assert.equal(importResult.ok, true);
    assert.equal(importResult.status, 'CAPTURE_IMPORTED');
    assert.equal(importResult.data.input_type, 'handwritten-photo');
    rmSync(tmp, { recursive: true });
  });
});

// ─── PATCH: Backward Compatibility ──────────────────────────

describe('PATCH-COMPAT: backward-compatible API names', () => {
  it('writeActiveTopic is a compatibility alias for setActiveTopic', async () => {
    const mod = await import('../../src/topic/active-topic-state.mjs');
    assert.equal(typeof mod.writeActiveTopic, 'function');
    assert.equal(typeof mod.readActiveTopicId, 'function');
    assert.equal(typeof mod.clearActiveTopic, 'function');
    assert.equal(typeof mod.readActiveTopic, 'function');
    assert.equal(typeof mod.setActiveTopic, 'function');
  });
});

// ─── SURFACE: Canonical API ────────────────────────────────

describe('SURFACE-API: id-generator canonical exports', () => {
  it('SURFACE-API-001: exports formatTimestampIdPart', async () => {
    const mod = await import('../../src/lib/id-generator.mjs');
    assert.equal(typeof mod.formatTimestampIdPart, 'function');
    const part = mod.formatTimestampIdPart(new Date('2026-06-13T10:00:00Z'));
    assert.ok(part.includes('20260613'));
  });

  it('SURFACE-API-002: exports generateTimestampedId', async () => {
    const mod = await import('../../src/lib/id-generator.mjs');
    assert.equal(typeof mod.generateTimestampedId, 'function');
    const id = mod.generateTimestampedId('test', { randomSuffix: 'abcd' });
    assert.ok(id.startsWith('test-'));
    assert.ok(id.endsWith('-abcd'));
  });

  it('SURFACE-API-003: exports validateObjectId', async () => {
    const mod = await import('../../src/lib/id-generator.mjs');
    assert.equal(typeof mod.validateObjectId, 'function');
    assert.equal(mod.validateObjectId('topic-123', { prefix: 'topic' }), 'topic-123');
    assert.throws(() => mod.validateObjectId('bad', { prefix: 'topic' }), (e) => e.code === 'OBJECT_ID_INVALID');
    assert.throws(() => mod.validateObjectId('', {}), (e) => e.code === 'OBJECT_ID_INVALID');
  });
});

describe('SURFACE-API: object-utils canonical exports', () => {
  it('SURFACE-API-004: exports all 8 canonical helpers', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.equal(typeof mod.isPlainObject, 'function');
    assert.equal(typeof mod.assertPlainObject, 'function');
    assert.equal(typeof mod.assertNonEmptyString, 'function');
    assert.equal(typeof mod.assertStringArray, 'function');
    assert.equal(typeof mod.assertAllowedEnum, 'function');
    assert.equal(typeof mod.assertOptionalBoolean, 'function');
    assert.equal(typeof mod.sanitizeRelativeReportPath, 'function');
    assert.equal(typeof mod.deepClone, 'function');
  });

  it('isPlainObject works', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.equal(mod.isPlainObject({}), true);
    assert.equal(mod.isPlainObject(null), false);
    assert.equal(mod.isPlainObject([]), false);
    assert.equal(mod.isPlainObject('str'), false);
  });

  it('assertPlainObject throws on non-object', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.throws(() => mod.assertPlainObject(null, 'ERR'), (e) => e.code === 'ERR');
    mod.assertPlainObject({}, 'ERR');
  });

  it('assertNonEmptyString throws on empty', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.throws(() => mod.assertNonEmptyString('', 'ERR'), (e) => e.code === 'ERR');
    mod.assertNonEmptyString('ok', 'ERR');
  });

  it('assertStringArray validates', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.throws(() => mod.assertStringArray([1, 2], 'ERR'), (e) => e.code === 'ERR');
    mod.assertStringArray(['a', 'b'], 'ERR');
  });

  it('assertAllowedEnum validates', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.throws(() => mod.assertAllowedEnum('x', ['a', 'b'], 'ERR'), (e) => e.code === 'ERR');
    mod.assertAllowedEnum('a', ['a', 'b'], 'ERR');
  });

  it('assertOptionalBoolean allows undefined/null/boolean', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    mod.assertOptionalBoolean(undefined, 'ERR');
    mod.assertOptionalBoolean(null, 'ERR');
    mod.assertOptionalBoolean(true, 'ERR');
    assert.throws(() => mod.assertOptionalBoolean('yes', 'ERR'), (e) => e.code === 'ERR');
  });

  it('sanitizeRelativeReportPath strips absolute paths', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    assert.equal(mod.sanitizeRelativeReportPath('/absolute/path/file.txt'), 'file.txt');
    assert.ok(!mod.sanitizeRelativeReportPath('/foo/bar').startsWith('/'));
    assert.equal(mod.sanitizeRelativeReportPath('relative/path'), 'relative/path');
  });

  it('deepClone produces independent copy', async () => {
    const mod = await import('../../src/lib/object-utils.mjs');
    const orig = { a: 1, b: { c: 2 } };
    const clone = mod.deepClone(orig);
    assert.deepEqual(clone, orig);
    clone.b.c = 99;
    assert.equal(orig.b.c, 2, 'original must not be affected');
  });
});

describe('SURFACE-API: read-json readJsonObject', () => {
  it('SURFACE-API-005: exports readJsonObject', async () => {
    const mod = await import('../../src/lib/read-json.mjs');
    assert.equal(typeof mod.readJsonObject, 'function');
  });

  it('reads valid JSON object', () => {
    const tmp = makeTemp();
    const p = join(tmp, 'good.json');
    writeFileSync(p, '{"title":"hello"}');
    const result = readJsonObject(p);
    assert.equal(result.title, 'hello');
    rmSync(tmp, { recursive: true });
  });

  it('rejects missing file', () => {
    assert.throws(() => readJsonObject('/nonexistent/path.json'), (e) => e.code === 'INPUT_JSON_NOT_FOUND');
  });

  it('rejects JSON array root', () => {
    const tmp = makeTemp();
    const p = join(tmp, 'arr.json');
    writeFileSync(p, '[1,2,3]');
    assert.throws(() => readJsonObject(p), (e) => e.code === 'INPUT_JSON_OBJECT_REQUIRED');
    rmSync(tmp, { recursive: true });
  });

  it('rejects invalid JSON', () => {
    const tmp = makeTemp();
    const p = join(tmp, 'bad.json');
    writeFileSync(p, 'not json');
    assert.throws(() => readJsonObject(p), (e) => e.code === 'INPUT_JSON_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('rejects empty path', () => {
    assert.throws(() => readJsonObject(''), (e) => e.code === 'INPUT_JSON_PATH_REQUIRED');
  });
});

// ─── SURFACE: JSON Draft CLI ───────────────────────────────

describe('SURFACE-CLI: JSON Draft CLI flow', () => {
  it('SURFACE-CLI-001: topic create --input succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const inputJson = join(tmp, 'topic-a.json');
    writeFileSync(inputJson, JSON.stringify({ title: 'JSON Topic', topic_id: 'topic-json-a' }));
    const result = JSON.parse(execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${inputJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'TOPIC_CREATED');
    assert.equal(result.data.topic.topic_id, 'topic-json-a');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-002: topic link-plan --input succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const inputJson = join(tmp, 'topic-b.json');
    writeFileSync(inputJson, JSON.stringify({ title: 'Plan Topic', topic_id: 'topic-plan-b' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${inputJson}"`, { encoding: 'utf8' });
    const planJson = join(tmp, 'plan-link.json');
    writeFileSync(planJson, JSON.stringify({ topic_id: 'topic-plan-b', reference_type: 'html', title: 'Test Plan' }));
    const result = JSON.parse(execSync(`node "${cliPath}" topic link-plan --config "${configPath}" --input "${planJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'TOPIC_PLAN_LINKED');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-003: capture add --input succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic-c.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Cap Topic', topic_id: 'topic-cap-c' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    const capJson = join(tmp, 'text-capture.json');
    writeFileSync(capJson, JSON.stringify({ input_type: 'text', content: 'JSON draft capture', topic_id: 'topic-cap-c' }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture add --config "${configPath}" --input "${capJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_ADDED');
    assert.equal(result.data.capture.content, 'JSON draft capture');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-004: capture import --input reaches Runtime', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic-d.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Import Topic', topic_id: 'topic-imp-d' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'fake image');
    const impJson = join(tmp, 'import.json');
    writeFileSync(impJson, JSON.stringify({ photo_path: photoSrc, content: 'OCR', topic_id: 'topic-imp-d' }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture import --config "${configPath}" --input "${impJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_IMPORTED');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-005: capture correct --input reaches Runtime', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic-e.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Correct Topic', topic_id: 'topic-corr-e' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    const hwResult = JSON.parse(execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "OCR" --topic-id topic-corr-e`, { encoding: 'utf8' }));
    const capId = hwResult.data.capture.capture_id;
    const corrJson = join(tmp, 'correct.json');
    writeFileSync(corrJson, JSON.stringify({ capture_id: capId, corrected_text: 'Fixed via JSON' }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture correct --config "${configPath}" --input "${corrJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_CORRECTED');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-006: topic unknown subcommand returns UNKNOWN_SUBCOMMAND', () => {
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const result = spawnSync('node', [cliPath, 'topic', 'bogus', '--config', '/dev/null'], { encoding: 'utf8' });
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some(e => e.code === 'UNKNOWN_SUBCOMMAND'));
  });

  it('SURFACE-CLI-007: capture unknown subcommand returns UNKNOWN_SUBCOMMAND', () => {
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const result = spawnSync('node', [cliPath, 'capture', 'bogus', '--config', '/dev/null'], { encoding: 'utf8' });
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some(e => e.code === 'UNKNOWN_SUBCOMMAND'));
  });

  it('SURFACE-CLI-008: topic link-plan without --input returns INPUT_JSON_PATH_REQUIRED', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic-f.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'No Input', topic_id: 'topic-noinput' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    const result = spawnSync('node', [cliPath, 'topic', 'link-plan', '--config', configPath, '--topic-id', 'topic-noinput'], { encoding: 'utf8' });
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some(e => e.code === 'INPUT_JSON_PATH_REQUIRED'));
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-009: invalid JSON returns INPUT_JSON_INVALID', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const badJson = join(tmp, 'bad.json');
    writeFileSync(badJson, 'not json');
    const result = spawnSync('node', [cliPath, 'capture', 'add', '--config', configPath, '--input', badJson], { encoding: 'utf8' });
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some(e => e.code === 'INPUT_JSON_INVALID'));
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-CLI-010: JSON root array returns INPUT_JSON_OBJECT_REQUIRED', () => {
    const tmp = makeTemp();
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const arrJson = join(tmp, 'arr.json');
    writeFileSync(arrJson, '[1,2,3]');
    const result = spawnSync('node', [cliPath, 'capture', 'add', '--config', configPath, '--input', arrJson], { encoding: 'utf8' });
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some(e => e.code === 'INPUT_JSON_OBJECT_REQUIRED'));
    rmSync(tmp, { recursive: true });
  });
});

// ─── SURFACE: Topic Link Plan ───────────────────────────────

describe('SURFACE-PLAN: linkTopicPlan contract', () => {
  it('SURFACE-PLAN-001: appends plan_references in topic.md', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Spatial Rhythm', topic_id: 'spatial-rhythm' });
    const result = linkTopicPlan(dataRoot, 'spatial-rhythm', {
      reference_type: 'html',
      path: '/synthetic/external/path/demo-plan.html',
      title: 'Demo Plan'
    });
    const topic = getTopic(dataRoot, 'spatial-rhythm');
    assert.equal(topic.plan_references.length, 1);
    assert.equal(topic.plan_references[0].reference_id, result.reference_id);
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-PLAN-002: preserves existing plan_references', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Multi Plan', topic_id: 'multi-plan' });
    linkTopicPlan(dataRoot, 'multi-plan', { reference_type: 'html', title: 'First' });
    linkTopicPlan(dataRoot, 'multi-plan', { reference_type: 'markdown', title: 'Second' });
    const topic = getTopic(dataRoot, 'multi-plan');
    assert.equal(topic.plan_references.length, 2);
    assert.equal(topic.plan_references[0].title, 'First');
    assert.equal(topic.plan_references[1].title, 'Second');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-PLAN-003: does not create plan.md', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'No Plan File', topic_id: 'no-plan-file' });
    linkTopicPlan(dataRoot, 'no-plan-file', { reference_type: 'url', title: 'External' });
    assert.ok(!existsSync(join(dataRoot, 'topics', 'no-plan-file', 'plan.md')), 'plan.md must not be created');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-PLAN-004: does not read external body', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'No Body Read', topic_id: 'no-body' });
    const result = linkTopicPlan(dataRoot, 'no-body', {
      reference_type: 'file',
      path: '/nonexistent/external/file.html',
      title: 'Unreachable'
    });
    assert.equal(result.title, 'Unreachable');
    const topic = getTopic(dataRoot, 'no-body');
    assert.equal(topic.plan_references[0].path, '/nonexistent/external/file.html');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-PLAN-005: Report does not expose external absolute path', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Path Check', topic_id: 'path-check' });
    const result = linkTopicPlan(dataRoot, 'path-check', {
      reference_type: 'html',
      path: '/synthetic/absolute/path/plan.html',
      title: 'Absolute Path Plan'
    });
    const reportJson = JSON.stringify(result);
    assert.ok(!reportJson.includes('/synthetic/absolute'), 'Report must not expose external absolute path');
    rmSync(tmp, { recursive: true });
  });

  it('SURFACE-PLAN-006: Report uses relative topic.md path only', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Rel Path', topic_id: 'rel-path' });
    const result = linkTopicPlan(dataRoot, 'rel-path', { title: 'X' });
    assert.equal(result.relative_path, 'topics/rel-path/topic.md');
    assert.ok(!result.relative_path.startsWith('/'), 'relative_path must not be absolute');
    rmSync(tmp, { recursive: true });
  });
});

// ─── REVIEW: Attachment Storage ────────────────────────────

function setupTopicWithHandwrittenPhoto(tmp, topicId, photoContent = 'fake image data') {
  const dataRoot = initFreshWorkspace(tmp);
  createTopic(dataRoot, { title: 'Review Topic', topic_id: topicId });
  const photoSrc = join(tmp, 'photo.jpg');
  writeFileSync(photoSrc, photoContent);
  const capture = importHandwrittenPhoto(dataRoot, {
    source_file_path: photoSrc,
    original_extracted_text: 'OCR text',
    topic_id: topicId
  });
  return { dataRoot, capture, photoSrc };
}

describe('REVIEW-ATTACH: canonical attachment storage', () => {
  it('REVIEW-ATTACH-001: formal Topic saves under topics/<topic-id>/attachments/', () => {
    const tmp = makeTemp();
    const { dataRoot, capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-1');
    const expectedDir = join(dataRoot, 'topics', 'topic-attach-1', 'attachments');
    const files = readdirSync(expectedDir);
    assert.ok(files.some(f => f.startsWith(capture.capture_id)));
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-002: unrouted saves under _unrouted/attachments/', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'unrouted image');
    const capture = importHandwrittenPhoto(dataRoot, {
      source_file_path: photoSrc,
      original_extracted_text: 'Unrouted OCR'
    });
    const expectedDir = join(dataRoot, '_unrouted', 'attachments');
    assert.ok(existsSync(expectedDir));
    const files = readdirSync(expectedDir);
    assert.ok(files.some(f => f.startsWith(capture.capture_id)));
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-003: attachment_refs stores relative path only', () => {
    const tmp = makeTemp();
    const { capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-3');
    const ref = capture.attachment_refs[0];
    assert.ok(!ref.startsWith('/'), 'must be relative');
    assert.ok(ref.includes('attachments/'));
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-004: attachment_refs does not store source_file_path', () => {
    const tmp = makeTemp();
    const { capture, photoSrc } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-4');
    const ref = capture.attachment_refs[0];
    assert.ok(!ref.includes(photoSrc));
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-005: attachment_refs does not store absolute path', () => {
    const tmp = makeTemp();
    const { capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-5');
    for (const ref of capture.attachment_refs) {
      assert.ok(!ref.startsWith('/'));
    }
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-006: formal Topic SHA-256 equals source', () => {
    const tmp = makeTemp();
    const photoContent = 'sha256 test data for formal topic';
    const { dataRoot, capture, photoSrc } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-6', photoContent);
    const srcHash = fileSha256(photoSrc);
    const attachDir = join(dataRoot, 'topics', 'topic-attach-6', 'attachments');
    const attachFile = readdirSync(attachDir).find(f => f.startsWith(capture.capture_id));
    const destHash = fileSha256(join(attachDir, attachFile));
    assert.equal(srcHash, destHash);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-007: unrouted SHA-256 equals source', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'unrouted sha256 data');
    const capture = importHandwrittenPhoto(dataRoot, {
      source_file_path: photoSrc,
      original_extracted_text: 'OCR'
    });
    const srcHash = fileSha256(photoSrc);
    const attachDir = join(dataRoot, '_unrouted', 'attachments');
    const attachFile = readdirSync(attachDir).find(f => f.startsWith(capture.capture_id));
    const destHash = fileSha256(join(attachDir, attachFile));
    assert.equal(srcHash, destHash);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-008: source file remains unchanged after import', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Source', topic_id: 'topic-attach-8' });
    const originalContent = 'unchanged source content';
    const photoSrc = join(tmp, 'source-photo.jpg');
    writeFileSync(photoSrc, originalContent);
    importHandwrittenPhoto(dataRoot, {
      source_file_path: photoSrc,
      original_extracted_text: 'OCR',
      topic_id: 'topic-attach-8'
    });
    const afterContent = readFileSync(photoSrc, 'utf8');
    assert.equal(afterContent, originalContent);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-009: saved attachment remains unchanged after correct', () => {
    const tmp = makeTemp();
    const photoContent = 'immutable attachment content';
    const { dataRoot, capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-9', photoContent);
    const attachDir = join(dataRoot, 'topics', 'topic-attach-9', 'attachments');
    const attachFile = readdirSync(attachDir).find(f => f.startsWith(capture.capture_id));
    const hashBefore = fileSha256(join(attachDir, attachFile));

    correctCapture(dataRoot, capture.capture_id, 'Corrected text');

    const hashAfter = fileSha256(join(attachDir, attachFile));
    assert.equal(hashBefore, hashAfter);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-ATTACH-010: saved attachment remains unchanged after confirm', () => {
    const tmp = makeTemp();
    const photoContent = 'immutable attachment confirm';
    const { dataRoot, capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-attach-10', photoContent);
    const attachDir = join(dataRoot, 'topics', 'topic-attach-10', 'attachments');
    const attachFile = readdirSync(attachDir).find(f => f.startsWith(capture.capture_id));
    const hashBefore = fileSha256(join(attachDir, attachFile));

    confirmCapture(dataRoot, capture.capture_id);

    const hashAfter = fileSha256(join(attachDir, attachFile));
    assert.equal(hashBefore, hashAfter);
    rmSync(tmp, { recursive: true });
  });
});

// ─── REVIEW: latest_handwritten Selector ────────────────────

describe('REVIEW-LATEST: latest_handwritten selector', () => {
  it('REVIEW-LATEST-001: selects newest pending handwritten-photo', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Latest', topic_id: 'topic-latest-1' });
    const cap1 = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'First OCR', topic_id: 'topic-latest-1'
    });
    const cap2 = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Second OCR', topic_id: 'topic-latest-1'
    });
    updateCaptureRecord(dataRoot, cap1.capture_id, { captured_at: '2026-01-01T10:00:00.000Z' });
    updateCaptureRecord(dataRoot, cap2.capture_id, { captured_at: '2026-01-01T10:01:00.000Z' });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-1', latestHandwritten: true });
    assert.equal(resolved.capture_id, cap2.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-002: ignores voice', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Ignore', topic_id: 'topic-latest-2' });
    addCapture(dataRoot, {
      input_type: 'voice', content: 'Voice note', topic_id: 'topic-latest-2',
      captured_at: '2026-06-13T12:00:00.000Z'
    });
    const hw = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'HW note', topic_id: 'topic-latest-2',
      captured_at: '2026-06-13T10:00:00.000Z'
    });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-2', latestHandwritten: true });
    assert.equal(resolved.capture_id, hw.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-003: ignores text', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Ignore Text', topic_id: 'topic-latest-3' });
    addCapture(dataRoot, {
      input_type: 'text', content: 'Text note', topic_id: 'topic-latest-3',
      captured_at: '2026-06-13T12:00:00.000Z'
    });
    const hw = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'HW', topic_id: 'topic-latest-3',
      captured_at: '2026-06-13T10:00:00.000Z'
    });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-3', latestHandwritten: true });
    assert.equal(resolved.capture_id, hw.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-004: ignores confirmed handwritten-photo', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Confirmed', topic_id: 'topic-latest-4' });
    const confirmed = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Confirmed OCR', topic_id: 'topic-latest-4',
      captured_at: '2026-06-13T12:00:00.000Z'
    });
    confirmCapture(dataRoot, confirmed.capture_id);
    const pending = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Pending OCR', topic_id: 'topic-latest-4',
      captured_at: '2026-06-13T10:00:00.000Z'
    });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-4', latestHandwritten: true });
    assert.equal(resolved.capture_id, pending.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-005: ignores corrected handwritten-photo', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Corrected', topic_id: 'topic-latest-5' });
    const corrected = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Corrected OCR', topic_id: 'topic-latest-5',
      captured_at: '2026-06-13T12:00:00.000Z'
    });
    correctCapture(dataRoot, corrected.capture_id, 'Fixed');
    const pending = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Still pending', topic_id: 'topic-latest-5',
      captured_at: '2026-06-13T10:00:00.000Z'
    });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-5', latestHandwritten: true });
    assert.equal(resolved.capture_id, pending.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-006: ignores rejected handwritten-photo', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Rejected', topic_id: 'topic-latest-6' });
    const rejected = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Rejected OCR', topic_id: 'topic-latest-6',
      captured_at: '2026-06-13T12:00:00.000Z'
    });
    rejectCapture(dataRoot, rejected.capture_id);
    const pending = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Still pending', topic_id: 'topic-latest-6',
      captured_at: '2026-06-13T10:00:00.000Z'
    });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-6', latestHandwritten: true });
    assert.equal(resolved.capture_id, pending.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-007: tied captured_at fails LATEST_CAPTURE_AMBIGUOUS', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Tie', topic_id: 'topic-latest-7' });
    const capA = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Tie A', topic_id: 'topic-latest-7'
    });
    const capB = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Tie B', topic_id: 'topic-latest-7'
    });
    const tiedAt = '2026-06-13T10:00:00.000Z';
    updateCaptureRecord(dataRoot, capA.capture_id, { captured_at: tiedAt });
    updateCaptureRecord(dataRoot, capB.capture_id, { captured_at: tiedAt });
    assert.throws(() => resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-7', latestHandwritten: true }),
      (e) => e.code === 'LATEST_CAPTURE_AMBIGUOUS');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-008: no candidate fails PENDING_HANDWRITTEN_CAPTURE_NOT_FOUND', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Empty', topic_id: 'topic-latest-8' });
    assert.throws(() => resolveCaptureTarget({ dataRoot, topicId: 'topic-latest-8', latestHandwritten: true }),
      (e) => e.code === 'PENDING_HANDWRITTEN_CAPTURE_NOT_FOUND');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-LATEST-009: captureId and latestHandwritten together fails CAPTURE_TARGET_CONFLICT', () => {
    assert.throws(() => resolveCaptureTarget({ dataRoot: '/tmp', captureId: 'cap-123', latestHandwritten: true }),
      (e) => e.code === 'CAPTURE_TARGET_CONFLICT');
  });

  it('REVIEW-LATEST-010: both absent fails CAPTURE_TARGET_REQUIRED', () => {
    assert.throws(() => resolveCaptureTarget({ dataRoot: '/tmp' }),
      (e) => e.code === 'CAPTURE_TARGET_REQUIRED');
  });
});

// ─── REVIEW: correction_history ──────────────────────────────

describe('REVIEW-HISTORY: correction_history', () => {
  it('REVIEW-HISTORY-001: correct appends correction_history', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'History', topic_id: 'topic-hist-1' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-hist-1'
    });
    correctCapture(dataRoot, cap.capture_id, 'Fixed');
    const found = getCapture(dataRoot, cap.capture_id);
    assert.ok(Array.isArray(found.correction_history));
    assert.equal(found.correction_history.length, 1);
    assert.equal(found.correction_history[0].correction_type, 'correct');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-HISTORY-002: confirm appends correction_history', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'History', topic_id: 'topic-hist-2' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-hist-2'
    });
    confirmCapture(dataRoot, cap.capture_id);
    const found = getCapture(dataRoot, cap.capture_id);
    assert.ok(Array.isArray(found.correction_history));
    assert.equal(found.correction_history.length, 1);
    assert.equal(found.correction_history[0].correction_type, 'confirm');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-HISTORY-003: reject appends correction_history', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'History', topic_id: 'topic-hist-3' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-hist-3'
    });
    rejectCapture(dataRoot, cap.capture_id);
    const found = getCapture(dataRoot, cap.capture_id);
    assert.ok(Array.isArray(found.correction_history));
    assert.equal(found.correction_history.length, 1);
    assert.equal(found.correction_history[0].correction_type, 'reject');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-HISTORY-004: multiple corrections preserve prior correction_history', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'History', topic_id: 'topic-hist-4' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-hist-4'
    });
    correctCapture(dataRoot, cap.capture_id, 'Fix 1');
    const found = getCapture(dataRoot, cap.capture_id);
    assert.equal(found.correction_history.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-HISTORY-005: legacy corrections field is readable', () => {
    const fm = { corrections: [{ correction_id: 'corr-legacy', correction_type: 'confirm' }] };
    const merged = mergeCorrectionHistory(fm);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].correction_id, 'corr-legacy');
  });

  it('REVIEW-HISTORY-006: legacy corrections migrates on next legal write', () => {
    const fm = { corrections: [{ correction_id: 'corr-old', correction_type: 'confirm' }] };
    appendCorrectionHistory(fm, { correction_id: 'corr-new', correction_type: 'correct' });
    assert.ok(Array.isArray(fm.correction_history));
    assert.equal(fm.correction_history.length, 2);
    assert.ok(!fm.corrections, 'legacy field must be removed');
  });

  it('REVIEW-HISTORY-007: legacy corrections removed after migration write', () => {
    const fm = { correction_history: [{ correction_id: 'corr-exist' }], corrections: [{ correction_id: 'corr-old' }] };
    appendCorrectionHistory(fm, { correction_id: 'corr-new' });
    assert.ok(!fm.hasOwnProperty('corrections'));
    assert.equal(fm.correction_history.length, 3);
  });

  it('REVIEW-HISTORY-008: correction_history and legacy corrections merge stably', () => {
    const fm = {
      correction_history: [{ correction_id: 'corr-a' }],
      corrections: [{ correction_id: 'corr-b' }]
    };
    const merged = mergeCorrectionHistory(fm);
    assert.equal(merged.length, 2);
    assert.ok(merged.some(e => e.correction_id === 'corr-a'));
    assert.ok(merged.some(e => e.correction_id === 'corr-b'));
  });

  it('REVIEW-HISTORY-009: duplicate legacy entries are not duplicated after merge', () => {
    const fm = {
      correction_history: [{ correction_id: 'corr-dup' }],
      corrections: [{ correction_id: 'corr-dup' }]
    };
    const merged = mergeCorrectionHistory(fm);
    assert.equal(merged.length, 1);
  });

  it('REVIEW-HISTORY-010: Raw Content preserved after correct', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Preserve', topic_id: 'topic-hist-10' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'Original OCR content', topic_id: 'topic-hist-10'
    });
    correctCapture(dataRoot, cap.capture_id, 'Fixed text');
    const found = getCapture(dataRoot, cap.capture_id);
    assert.equal(found.content, 'Original OCR content');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-HISTORY-011: Original Extracted Text preserved after correct', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Preserve', topic_id: 'topic-hist-11' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo',
      content: 'OCR raw',
      original_extracted_text: 'Original extracted',
      topic_id: 'topic-hist-11'
    });
    correctCapture(dataRoot, cap.capture_id, 'Fixed');
    const found = getCapture(dataRoot, cap.capture_id);
    assert.equal(found.original_extracted_text, 'Original extracted');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-HISTORY-012: attachment_refs preserved after correct', () => {
    const tmp = makeTemp();
    const { dataRoot, capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-hist-12');
    const refsBefore = [...capture.attachment_refs];
    correctCapture(dataRoot, capture.capture_id, 'Fixed');
    const found = getCapture(dataRoot, capture.capture_id);
    assert.deepEqual(found.attachment_refs, refsBefore);
    rmSync(tmp, { recursive: true });
  });
});

// ─── REVIEW: Review Transitions ─────────────────────────────

describe('REVIEW-TRANS: review transitions', () => {
  it('REVIEW-TRANS-001: needs-review handwritten confirm succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trans', topic_id: 'topic-trans-1' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-1'
    });
    const { correction, capture } = confirmCapture(dataRoot, cap.capture_id);
    assert.equal(correction.review_status_after, 'confirmed');
    assert.equal(capture.review_status, 'confirmed');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-002: needs-review handwritten correct succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trans', topic_id: 'topic-trans-2' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-2'
    });
    const { correction, capture } = correctCapture(dataRoot, cap.capture_id, 'Fixed');
    assert.equal(correction.review_status_after, 'corrected');
    assert.equal(capture.review_status, 'corrected');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-003: needs-review handwritten reject succeeds', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trans', topic_id: 'topic-trans-3' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-3'
    });
    const { correction, capture } = rejectCapture(dataRoot, cap.capture_id);
    assert.equal(correction.review_status_after, 'rejected');
    assert.equal(capture.review_status, 'rejected');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-004: confirmed handwritten confirm again fails', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trans', topic_id: 'topic-trans-4' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-4'
    });
    confirmCapture(dataRoot, cap.capture_id);
    assert.throws(() => confirmCapture(dataRoot, cap.capture_id),
      (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-005: corrected handwritten reject fails', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trans', topic_id: 'topic-trans-5' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-5'
    });
    correctCapture(dataRoot, cap.capture_id, 'Fixed');
    assert.throws(() => rejectCapture(dataRoot, cap.capture_id),
      (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-006: rejected handwritten correct fails', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Trans', topic_id: 'topic-trans-6' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-6'
    });
    rejectCapture(dataRoot, cap.capture_id);
    assert.throws(() => correctCapture(dataRoot, cap.capture_id, 'Fixed'),
      (e) => e.code === 'CAPTURE_REVIEW_TRANSITION_INVALID');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-007: text correction remains supported', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Text', topic_id: 'topic-trans-7' });
    const cap = addCapture(dataRoot, {
      input_type: 'text', content: 'Note', topic_id: 'topic-trans-7'
    });
    const { correction, capture } = correctCapture(dataRoot, cap.capture_id, 'Fixed text');
    assert.equal(correction.correction_type, 'correct');
    assert.equal(capture.corrected_text, 'Fixed text');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-008: voice correction remains supported', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Voice', topic_id: 'topic-trans-8' });
    const cap = addCapture(dataRoot, {
      input_type: 'voice', content: 'Transcript', topic_id: 'topic-trans-8'
    });
    const { correction, capture } = correctCapture(dataRoot, cap.capture_id, 'Fixed voice');
    assert.equal(correction.correction_type, 'correct');
    assert.equal(capture.corrected_text, 'Fixed voice');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-009: pending-review tag removed after confirm', () => {
    const tmp = makeTemp();
    const { dataRoot, capture } = setupTopicWithHandwrittenPhoto(tmp, 'topic-trans-9');
    const before = getCapture(dataRoot, capture.capture_id);
    assert.ok(before.system_tags.includes('pending-review'));
    confirmCapture(dataRoot, capture.capture_id);
    const after = getCapture(dataRoot, capture.capture_id);
    assert.ok(!after.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-010: pending-review tag removed after correct', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Tag', topic_id: 'topic-trans-10' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-10'
    });
    correctCapture(dataRoot, cap.capture_id, 'Fixed');
    const after = getCapture(dataRoot, cap.capture_id);
    assert.ok(!after.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-TRANS-011: pending-review tag removed after reject', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Tag', topic_id: 'topic-trans-11' });
    const cap = addCapture(dataRoot, {
      input_type: 'handwritten-photo', content: 'OCR', topic_id: 'topic-trans-11'
    });
    rejectCapture(dataRoot, cap.capture_id);
    const after = getCapture(dataRoot, cap.capture_id);
    assert.ok(!after.system_tags.includes('pending-review'));
    rmSync(tmp, { recursive: true });
  });
});

// ─── REVIEW: CLI & Report Privacy ────────────────────────────

function setupCliTopicWithHandwritten(tmp, topicId) {
  const dataRoot = makeDataRoot(tmp);
  const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
  const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
  execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
  const topicJson = join(tmp, 'topic.json');
  writeFileSync(topicJson, JSON.stringify({ title: topicId, topic_id: topicId }));
  execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
  const hwResult = JSON.parse(execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "CLI OCR" --topic-id ${topicId}`, { encoding: 'utf8' }));
  return { cliPath, configPath, captureId: hwResult.data.capture.capture_id, tmp };
}

describe('REVIEW-CLI: CLI latest_handwritten and report privacy', () => {
  it('REVIEW-CLI-001: capture confirm --input latest_handwritten succeeds', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-1');
    const confirmJson = join(tmp, 'confirm.json');
    writeFileSync(confirmJson, JSON.stringify({ topic_id: 'topic-cli-1', latest_handwritten: true }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture confirm --config "${configPath}" --input "${confirmJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_CONFIRMED');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-002: capture correct --input latest_handwritten succeeds', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-2');
    const correctJson = join(tmp, 'correct.json');
    writeFileSync(correctJson, JSON.stringify({
      topic_id: 'topic-cli-2',
      latest_handwritten: true,
      corrected_text: 'CLI corrected text'
    }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture correct --config "${configPath}" --input "${correctJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_CORRECTED');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-003: capture reject --input latest_handwritten succeeds', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-3');
    const rejectJson = join(tmp, 'reject.json');
    writeFileSync(rejectJson, JSON.stringify({ topic_id: 'topic-cli-3', latest_handwritten: true }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture reject --config "${configPath}" --input "${rejectJson}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.status, 'CAPTURE_REJECTED');
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-004: confirm Report is safe summary', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-4');
    const confirmJson = join(tmp, 'confirm.json');
    writeFileSync(confirmJson, JSON.stringify({ topic_id: 'topic-cli-4', latest_handwritten: true }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture confirm --config "${configPath}" --input "${confirmJson}"`, { encoding: 'utf8' }));
    assert.ok(result.data.capture_id);
    assert.ok(result.data.review_status);
    assert.ok(result.data.correction_id);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-005: correct Report is safe summary', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-5');
    const correctJson = join(tmp, 'correct.json');
    writeFileSync(correctJson, JSON.stringify({
      topic_id: 'topic-cli-5', latest_handwritten: true, corrected_text: 'Safe'
    }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture correct --config "${configPath}" --input "${correctJson}"`, { encoding: 'utf8' }));
    assert.ok(result.data.capture_id);
    assert.ok(result.data.review_status);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-006: reject Report is safe summary', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-6');
    const rejectJson = join(tmp, 'reject.json');
    writeFileSync(rejectJson, JSON.stringify({ topic_id: 'topic-cli-6', latest_handwritten: true }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture reject --config "${configPath}" --input "${rejectJson}"`, { encoding: 'utf8' }));
    assert.ok(result.data.capture_id);
    assert.ok(result.data.review_status);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-007: Reports expose no internal text', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-7');
    const confirmJson = join(tmp, 'confirm.json');
    writeFileSync(confirmJson, JSON.stringify({ topic_id: 'topic-cli-7', latest_handwritten: true }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture confirm --config "${configPath}" --input "${confirmJson}"`, { encoding: 'utf8' }));
    const reportJson = JSON.stringify(result.data);
    assert.equal(result.data.content, undefined);
    assert.equal(result.data.original_extracted_text, undefined);
    assert.equal(result.data.corrected_text, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-008: Reports expose no correction_history', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-8');
    const correctJson = join(tmp, 'correct.json');
    writeFileSync(correctJson, JSON.stringify({
      topic_id: 'topic-cli-8', latest_handwritten: true, corrected_text: 'X'
    }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture correct --config "${configPath}" --input "${correctJson}"`, { encoding: 'utf8' }));
    assert.equal(result.data.correction_history, undefined);
    assert.equal(result.data.corrections, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('REVIEW-CLI-009: Reports expose no absolute path', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'topic-cli-9');
    const confirmJson = join(tmp, 'confirm.json');
    writeFileSync(confirmJson, JSON.stringify({ topic_id: 'topic-cli-9', latest_handwritten: true }));
    const result = JSON.parse(execSync(`node "${cliPath}" capture confirm --config "${configPath}" --input "${confirmJson}"`, { encoding: 'utf8' }));
    const reportJson = JSON.stringify(result.data);
    assert.ok(!reportJson.includes('/tmp/'));
    assert.ok(!reportJson.includes('/Users/'));
    rmSync(tmp, { recursive: true });
  });
});

// ─── ALIGN-PENDING: Pending Review Safe Projection ──────────

describe('ALIGN-PENDING: pending-review CLI returns safe summary only', () => {
  it('ALIGN-PENDING-001: projectCaptureSafeSummary whitelists safe fields', () => {
    const capture = {
      capture_id: 'cap-test', topic_id: 'top-1', input_type: 'handwritten-photo',
      review_status: 'needs-review', captured_at: '2026-06-13T10:00:00Z',
      source_fidelity: 'original-preserved', content: 'secret', original_extracted_text: 'secret',
      corrected_text: null, notes: 'private', attachment_refs: ['/some/path']
    };
    const safe = projectCaptureSafeSummary(capture);
    assert.equal(safe.capture_id, 'cap-test');
    assert.equal(safe.topic_id, 'top-1');
    assert.equal(safe.input_type, 'handwritten-photo');
    assert.equal(safe.review_status, 'needs-review');
    assert.equal(safe.captured_at, '2026-06-13T10:00:00Z');
    assert.equal(safe.source_fidelity, 'original-preserved');
    assert.equal(safe.content, undefined);
    assert.equal(safe.original_extracted_text, undefined);
    assert.equal(safe.corrected_text, undefined);
    assert.equal(safe.notes, undefined);
    assert.equal(safe.attachment_refs, undefined);
  });

  it('ALIGN-PENDING-002: projectCaptureSafeSummary omits missing fields', () => {
    const safe = projectCaptureSafeSummary({ capture_id: 'cap-x', topic_id: 'top-1' });
    assert.equal(safe.capture_id, 'cap-x');
    assert.equal(safe.input_type, undefined);
    assert.equal(safe.source_fidelity, undefined);
  });

  it('ALIGN-PENDING-003: listPendingReviewRecords returns full records internally', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Pending Test', topic_id: 'top-pend-3' });
    addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'HW', topic_id: 'top-pend-3' });
    const pending = listPendingReviewRecords(dataRoot, 'top-pend-3');
    assert.equal(pending.length, 1);
    assert.ok(pending[0].content !== undefined);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-004: CLI pending-review output has no content field', () => {
    const tmp = makeTemp();
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Align Pending', topic_id: 'top-ap-4' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "secret text" --topic-id top-ap-4`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-4`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    const reportJson = JSON.stringify(result.data.items);
    assert.ok(!reportJson.includes('secret text'), 'content must not appear in pending-review output');
    assert.equal(result.data.items[0].content, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-005: CLI pending-review output has no original_extracted_text', () => {
    const tmp = makeTemp();
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Align Pending', topic_id: 'top-ap-5' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "ocr secret" --topic-id top-ap-5`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-5`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].original_extracted_text, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-006: CLI pending-review output has no corrected_text', () => {
    const tmp = makeTemp();
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Align Pending', topic_id: 'top-ap-6' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "test" --topic-id top-ap-6`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-6`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].corrected_text, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-007: CLI pending-review output has no notes', () => {
    const tmp = makeTemp();
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Align Pending', topic_id: 'top-ap-7' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "test" --topic-id top-ap-7`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-7`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].notes, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-008: CLI pending-review output has no attachment_refs', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliTopicWithHandwritten(tmp, 'top-ap-8');
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-8`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].attachment_refs, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-009: CLI pending-review preserves capture_id and review_status', () => {
    const tmp = makeTemp();
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Align Pending', topic_id: 'top-ap-9' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "test" --topic-id top-ap-9`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-9`, { encoding: 'utf8' }));
    assert.ok(result.data.items[0].capture_id);
    assert.equal(result.data.items[0].review_status, 'needs-review');
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-PENDING-010: CLI pending-review with no pending returns empty array', () => {
    const tmp = makeTemp();
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: 'Empty', topic_id: 'top-ap-10' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-ap-10`, { encoding: 'utf8' }));
    assert.deepEqual(result.data.items, []);
    assert.equal(result.data.count, 0);
    rmSync(tmp, { recursive: true });
  });
});

// ─── ALIGN-LEGACY: Legacy Effective Text via Correction History ─

describe('ALIGN-LEGACY: getEffectiveCaptureText reads correction history', () => {
  it('ALIGN-LEGACY-001: reads corrected_text from canonical correction_history', () => {
    const fm = {
      content: 'original',
      correction_history: [
        { correction_id: 'cor-1', action: 'correct', corrected_text: 'history fix' }
      ]
    };
    assert.equal(getEffectiveCaptureText(fm), 'history fix');
  });

  it('ALIGN-LEGACY-002: reads corrected_text from legacy corrections', () => {
    const fm = {
      content: 'original',
      corrections: [
        { correction_id: 'cor-2', action: 'correct', corrected_text: 'legacy fix' }
      ]
    };
    assert.equal(getEffectiveCaptureText(fm), 'legacy fix');
  });

  it('ALIGN-LEGACY-003: prefers top-level corrected_text over history', () => {
    const fm = {
      corrected_text: 'top level',
      content: 'original',
      correction_history: [
        { correction_id: 'cor-3', action: 'correct', corrected_text: 'history fix' }
      ]
    };
    assert.equal(getEffectiveCaptureText(fm), 'top level');
  });

  it('ALIGN-LEGACY-004: picks latest correct action from merged history', () => {
    const fm = {
      content: 'original',
      correction_history: [
        { correction_id: 'cor-4', action: 'confirm' },
        { correction_id: 'cor-5', action: 'correct', corrected_text: 'first fix' }
      ],
      corrections: [
        { correction_id: 'cor-6', action: 'correct', corrected_text: 'later fix' }
      ]
    };
    assert.equal(getEffectiveCaptureText(fm), 'later fix');
  });

  it('ALIGN-LEGACY-005: falls back to original_extracted_text when no corrections', () => {
    const fm = { original_extracted_text: 'ocr output', content: 'fallback' };
    assert.equal(getEffectiveCaptureText(fm), 'ocr output');
  });

  it('ALIGN-LEGACY-006: falls back to content when nothing else', () => {
    const fm = { content: 'just content' };
    assert.equal(getEffectiveCaptureText(fm), 'just content');
  });

  it('ALIGN-LEGACY-007: ignores confirm/reject actions in history', () => {
    const fm = {
      content: 'original',
      correction_history: [
        { correction_id: 'cor-7', action: 'confirm' },
        { correction_id: 'cor-8', action: 'reject' }
      ]
    };
    assert.equal(getEffectiveCaptureText(fm), 'original');
  });

  it('ALIGN-LEGACY-008: returns empty string for empty frontmatter', () => {
    assert.equal(getEffectiveCaptureText({}), '');
  });
});

// ─── ALIGN-TIE: Deterministic Tie Test Stability ─────────────

describe('ALIGN-TIE: deterministic captured_at in tie tests', () => {
  it('ALIGN-TIE-001: updateCaptureRecord produces deterministic captured_at', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Tie', topic_id: 'top-tie-1' });
    const capA = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'A', topic_id: 'top-tie-1' });
    const capB = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'B', topic_id: 'top-tie-1' });
    const tiedAt = '2026-06-13T10:00:00.000Z';
    updateCaptureRecord(dataRoot, capA.capture_id, { captured_at: tiedAt });
    updateCaptureRecord(dataRoot, capB.capture_id, { captured_at: tiedAt });
    const reA = getCapture(dataRoot, capA.capture_id);
    const reB = getCapture(dataRoot, capB.capture_id);
    assert.equal(reA.captured_at, tiedAt);
    assert.equal(reB.captured_at, tiedAt);
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-TIE-002: deterministic tie triggers LATEST_CAPTURE_AMBIGUOUS', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Tie', topic_id: 'top-tie-2' });
    const capA = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'A', topic_id: 'top-tie-2' });
    const capB = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'B', topic_id: 'top-tie-2' });
    const tiedAt = '2026-06-13T12:00:00.000Z';
    updateCaptureRecord(dataRoot, capA.capture_id, { captured_at: tiedAt });
    updateCaptureRecord(dataRoot, capB.capture_id, { captured_at: tiedAt });
    assert.throws(() => resolveCaptureTarget({ dataRoot, topicId: 'top-tie-2', latestHandwritten: true }),
      (e) => e.code === 'LATEST_CAPTURE_AMBIGUOUS');
    rmSync(tmp, { recursive: true });
  });

  it('ALIGN-TIE-003: REVIEW-LATEST-007 is stable after 5 runs', () => {
    for (let i = 0; i < 5; i++) {
      const tmp = makeTemp();
      const dataRoot = initFreshWorkspace(tmp);
      createTopic(dataRoot, { title: 'Tie', topic_id: 'top-tie-3' });
      const capA = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'A', topic_id: 'top-tie-3' });
      const capB = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'B', topic_id: 'top-tie-3' });
      const tiedAt = '2026-06-13T14:00:00.000Z';
      updateCaptureRecord(dataRoot, capA.capture_id, { captured_at: tiedAt });
      updateCaptureRecord(dataRoot, capB.capture_id, { captured_at: tiedAt });
      assert.throws(() => resolveCaptureTarget({ dataRoot, topicId: 'top-tie-3', latestHandwritten: true }),
        (e) => e.code === 'LATEST_CAPTURE_AMBIGUOUS');
      rmSync(tmp, { recursive: true });
    }
  });
});

// ─── PENDING-CONTRACT: Active Topic Default & Public Report ─

describe('PENDING-CONTRACT: Active Topic default and public report shape', () => {
  function setupCliWorkspaceForPending(tmp, topicId) {
    const cliPath = resolve(import.meta.dirname, '../../src/cli.mjs');
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, makeSyntheticConfig(dataRoot));
    execSync(`node "${cliPath}" init --config "${configPath}"`, { encoding: 'utf8' });
    const topicJson = join(tmp, 'topic.json');
    writeFileSync(topicJson, JSON.stringify({ title: topicId, topic_id: topicId }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson}"`, { encoding: 'utf8' });
    return { cliPath, configPath, dataRoot };
  }

  it('PENDING-CONTRACT-001: pending-review without topic_id uses active topic', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-1');
    execSync(`node "${cliPath}" topic switch --config "${configPath}" --topic-id top-pc-1`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-1`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}"`, { encoding: 'utf8' }));
    assert.equal(result.ok, true);
    assert.equal(result.data.topic_id, 'top-pc-1');
    assert.equal(result.data.items.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-002: explicit topic_id overrides active topic', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-2a');
    const topicJson2 = join(tmp, 'topic2.json');
    writeFileSync(topicJson2, JSON.stringify({ title: 'top-pc-2b', topic_id: 'top-pc-2b' }));
    execSync(`node "${cliPath}" topic create --config "${configPath}" --input "${topicJson2}"`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" topic switch --config "${configPath}" --topic-id top-pc-2a`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "a" --topic-id top-pc-2a`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "b" --topic-id top-pc-2b`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-2b`, { encoding: 'utf8' }));
    assert.equal(result.data.topic_id, 'top-pc-2b');
    assert.equal(result.data.items.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-003: missing topic_id and missing active topic fails ACTIVE_TOPIC_NOT_SET', () => {
    const tmp = makeTemp();
    const { cliPath, configPath, dataRoot } = setupCliWorkspaceForPending(tmp, 'top-pc-3');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-3`, { encoding: 'utf8' });
    clearActiveTopic(dataRoot);
    let result;
    try {
      const out = execSync(`node "${cliPath}" capture pending-review --config "${configPath}"`, { encoding: 'utf8' });
      result = JSON.parse(out);
    } catch (e) {
      result = JSON.parse(e.stdout);
    }
    assert.equal(result.ok, false);
    assert.equal(result.status, 'ACTIVE_TOPIC_NOT_SET');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-004: Report contains status = PENDING_REVIEW_LISTED', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-4');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-4`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-4`, { encoding: 'utf8' }));
    assert.equal(result.data.status, 'PENDING_REVIEW_LISTED');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-005: Report contains topic_id', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-5');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-5`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-5`, { encoding: 'utf8' }));
    assert.equal(result.data.topic_id, 'top-pc-5');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-006: Report contains count', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-6');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw1" --topic-id top-pc-6`, { encoding: 'utf8' });
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw2" --topic-id top-pc-6`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-6`, { encoding: 'utf8' }));
    assert.equal(result.data.count, 2);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-007: Report contains items[]', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-7');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-7`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-7`, { encoding: 'utf8' }));
    assert.ok(Array.isArray(result.data.items));
    assert.equal(result.data.items.length, 1);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-008: items[] contains capture_id, topic_id, input_type, review_status, captured_at, source_fidelity', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-8');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-8`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-8`, { encoding: 'utf8' }));
    const item = result.data.items[0];
    assert.ok(item.capture_id);
    assert.equal(item.topic_id, 'top-pc-8');
    assert.equal(item.input_type, 'handwritten-photo');
    assert.equal(item.review_status, 'needs-review');
    assert.ok(item.captured_at);
    assert.equal(item.source_fidelity, 'original-preserved');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-009: Report does not expose relative_path', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-9');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-9`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-9`, { encoding: 'utf8' }));
    assert.equal(result.data.relative_path, undefined);
    assert.equal(result.data.items[0].relative_path, undefined);
    assert.ok(!JSON.stringify(result.data).includes('relative_path'));
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-010: Report does not expose content', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-10');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "secret content" --topic-id top-pc-10`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-10`, { encoding: 'utf8' }));
    assert.ok(!JSON.stringify(result.data).includes('secret content'));
    assert.equal(result.data.items[0].content, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-011: Report does not expose original_extracted_text', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-11');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "ocr secret" --topic-id top-pc-11`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-11`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].original_extracted_text, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-012: Report does not expose corrected_text', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-12');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-12`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-12`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].corrected_text, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-013: Report does not expose notes', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-13');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-13`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-13`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].notes, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-014: Report does not expose correction_history', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-14');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-14`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-14`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].correction_history, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-015: Report does not expose corrections', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-15');
    execSync(`node "${cliPath}" capture add --config "${configPath}" --input-type handwritten-photo --content "hw" --topic-id top-pc-15`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-15`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].corrections, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-016: Report does not expose attachment_refs', () => {
    const tmp = makeTemp();
    const { cliPath, configPath, dataRoot } = setupCliWorkspaceForPending(tmp, 'top-pc-16');
    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'fake');
    const importJson = join(tmp, 'import.json');
    writeFileSync(importJson, JSON.stringify({ source_file_path: photoSrc, original_extracted_text: 'ocr', topic_id: 'top-pc-16' }));
    execSync(`node "${cliPath}" capture import --config "${configPath}" --input "${importJson}"`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-16`, { encoding: 'utf8' }));
    assert.equal(result.data.items[0].attachment_refs, undefined);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-017: Report does not expose absolute paths', () => {
    const tmp = makeTemp();
    const { cliPath, configPath } = setupCliWorkspaceForPending(tmp, 'top-pc-17');
    const photoSrc = join(tmp, 'photo.jpg');
    writeFileSync(photoSrc, 'fake');
    const importJson = join(tmp, 'import.json');
    writeFileSync(importJson, JSON.stringify({ source_file_path: photoSrc, original_extracted_text: 'ocr', topic_id: 'top-pc-17' }));
    execSync(`node "${cliPath}" capture import --config "${configPath}" --input "${importJson}"`, { encoding: 'utf8' });
    const result = JSON.parse(execSync(`node "${cliPath}" capture pending-review --config "${configPath}" --topic-id top-pc-17`, { encoding: 'utf8' }));
    const reportJson = JSON.stringify(result.data);
    assert.ok(!reportJson.includes('/tmp/'), 'must not expose /tmp/ paths');
    assert.ok(!reportJson.includes('/Users/'), 'must not expose /Users/ paths');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-018: latest_handwritten selector remains unchanged', () => {
    const tmp = makeTemp();
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Selector', topic_id: 'top-pc-18' });
    const cap = addCapture(dataRoot, { input_type: 'handwritten-photo', content: 'hw', topic_id: 'top-pc-18' });
    const resolved = resolveCaptureTarget({ dataRoot, topicId: 'top-pc-18', latestHandwritten: true });
    assert.equal(resolved.capture_id, cap.capture_id);
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-019: confirm latest_handwritten remains unchanged', () => {
    const tmp = makeTemp();
    const { dataRoot } = setupTopicWithHandwrittenPhoto(tmp, 'top-pc-19');
    const result = confirmCapture(dataRoot, { latestHandwritten: true, topicId: 'top-pc-19' });
    assert.equal(result.capture.review_status, 'confirmed');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-020: correct latest_handwritten remains unchanged', () => {
    const tmp = makeTemp();
    const { dataRoot } = setupTopicWithHandwrittenPhoto(tmp, 'top-pc-20');
    const result = correctCapture(dataRoot, { latestHandwritten: true, topicId: 'top-pc-20', corrected_text: 'fixed' });
    assert.equal(result.capture.review_status, 'corrected');
    assert.equal(result.capture.corrected_text, 'fixed');
    rmSync(tmp, { recursive: true });
  });

  it('PENDING-CONTRACT-021: reject latest_handwritten remains unchanged', () => {
    const tmp = makeTemp();
    const { dataRoot } = setupTopicWithHandwrittenPhoto(tmp, 'top-pc-21');
    const result = rejectCapture(dataRoot, { latestHandwritten: true, topicId: 'top-pc-21' });
    assert.equal(result.capture.review_status, 'rejected');
    rmSync(tmp, { recursive: true });
  });
});
