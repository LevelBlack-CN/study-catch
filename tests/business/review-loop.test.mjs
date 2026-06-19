import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execSync } from 'node:child_process';
import { stringify as stringifyYaml } from 'yaml';

import { initWorkspace } from '../../src/workspace/init-workspace.mjs';
import { createTopic } from '../../src/topic/topic-runtime.mjs';
import { writeActiveTopic, clearActiveTopic } from '../../src/topic/active-topic-state.mjs';
import { addCapture, listPendingReview, importHandwrittenPhoto } from '../../src/capture/capture-runtime.mjs';
import { confirmCapture } from '../../src/capture/correction-runtime.mjs';
import { importMaterial } from '../../src/material/material-runtime.mjs';
import { listMaterials } from '../../src/material/material-runtime.mjs';

import { addTag, listTags, confirmTag, rejectTag, getTag } from '../../src/tag/tag-runtime.mjs';
import { projectTag, projectTagListed, projectTagTransition } from '../../src/tag/tag-report-projection.mjs';
import { validateTagType, validateTagStatus, initialStatusForType, normalizeTargetRefs, assertLabel } from '../../src/tag/tag-body.mjs';

import { prepareDigest, createDigest, reviseDigest, approveDigest, listDigests, getDigest, getPacket } from '../../src/digest/digest-runtime.mjs';
import { renderDigestMarkdown, renderDigestForOutput } from '../../src/digest/digest-render.mjs';
import { projectDigestPacket, projectDigestsListed, projectDigestSummary } from '../../src/digest/digest-report-projection.mjs';
import { validateProfile, normalizeAgentSuggestions, normalizeSections, mergeSections, emptySections } from '../../src/digest/digest-body.mjs';

import { addSchedule, listSchedules, listDue, completeSchedule, getSchedule } from '../../src/schedule/schedule-runtime.mjs';
import { projectSchedulesListed, projectSchedulesDue, projectScheduleCompleted } from '../../src/schedule/schedule-report-projection.mjs';
import { validateCadence, advanceDate } from '../../src/schedule/schedule-body.mjs';

import { StudyCatchError } from '../../src/lib/errors.mjs';
import { readCanonicalMarkdown } from '../../src/lib/canonical-markdown.mjs';

// ─── helpers ──────────────────────────────────────────────

function throwsCode(fn, code) {
  assert.throws(fn, (e) => e.code === code);
}

function makeTemp() {
  return mkdtempSync(join(tmpdir(), 'sc-rl-'));
}

function makeDataRoot(tmp) {
  const dataRoot = join(tmp, 'StudyCatchData');
  mkdirSync(dataRoot, { recursive: true });
  return dataRoot;
}

function writeConfig(tmp, config) {
  const p = join(tmp, 'study-catch.config.local.yaml');
  writeFileSync(p, stringifyYaml(config), 'utf8');
  return p;
}

function initFreshWorkspace(tmp) {
  const dataRoot = makeDataRoot(tmp);
  writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
  initWorkspace(dataRoot, {});
  return dataRoot;
}

function writeSource(tmp, name, content) {
  const p = join(tmp, name);
  writeFileSync(p, content);
  return p;
}

function cliPath() {
  return resolve(import.meta.dirname, '../../src/cli.mjs');
}

function runCli(configPath, args) {
  try {
    const stdout = execSync(`node "${cliPath()}" ${args} --config "${configPath}"`, { encoding: 'utf8' });
    return JSON.parse(stdout);
  } catch (e) {
    if (e.stdout) {
      try { return JSON.parse(e.stdout); } catch {}
    }
    throw e;
  }
}

function runCliRaw(configPath, args) {
  return execSync(`node "${cliPath()}" ${args} --config "${configPath}"`, { encoding: 'utf8' });
}

const TMP_DIRS = [];
function track(tmp) { TMP_DIRS.push(tmp); return tmp; }

afterEach(() => {
  while (TMP_DIRS.length) {
    const t = TMP_DIRS.pop();
    try { rmSync(t, { recursive: true, force: true }); } catch {}
  }
});

function setupTopicAndCapture(inputType = 'text', extraCaptureInput = {}) {
  const tmp = track(makeTemp());
  const dataRoot = initFreshWorkspace(tmp);
  const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
  createTopic(dataRoot, { title: 'Spatial Rhythm', topic_id: 'spatial-rhythm' });
  writeActiveTopic(dataRoot, 'spatial-rhythm');
  const capture = addCapture(dataRoot, {
    input_type: inputType,
    content: extraCaptureInput.content ?? 'Tree shade changes perceived comfort.',
    topic_id: 'spatial-rhythm',
    ...extraCaptureInput
  });
  return { tmp, dataRoot, configPath, capture };
}

function setupTopicAndReviewedHandwritten() {
  const tmp = track(makeTemp());
  const dataRoot = initFreshWorkspace(tmp);
  const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
  createTopic(dataRoot, { title: 'Spatial Rhythm', topic_id: 'spatial-rhythm' });
  writeActiveTopic(dataRoot, 'spatial-rhythm');
  const imagePath = writeSource(tmp, 'note.jpg', 'fake-jpg-bytes');
  const cap = importHandwrittenPhoto({ dataRoot, draft: { source_file_path: imagePath, content: 'rough OCR text', topic_id: 'spatial-rhythm' } });
  const { capture } = confirmCapture(dataRoot, { latestHandwritten: true, topicId: 'spatial-rhythm' });
  return { tmp, dataRoot, configPath, capture, captureId: cap.capture_id };
}

function setupTopicAndMarkdownMaterial() {
  const tmp = track(makeTemp());
  const dataRoot = initFreshWorkspace(tmp);
  const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
  createTopic(dataRoot, { title: 'Spatial Rhythm', topic_id: 'spatial-rhythm' });
  writeActiveTopic(dataRoot, 'spatial-rhythm');
  const mdPath = writeSource(tmp, 'paper.md', '# Notes\n\nSome extracted content.');
  const material = importMaterial({ dataRoot, draft: { source_file_path: mdPath, topic_id: 'spatial-rhythm' } });
  return { tmp, dataRoot, configPath, material };
}

// ─── TAG-001..015 ─────────────────────────────────────────

describe('TAG: body validation', () => {
  it('TAG-BODY-001: validateTagType accepts user/agent-suggested/system/relationship', () => {
    assert.equal(validateTagType('user'), 'user');
    assert.equal(validateTagType('agent-suggested'), 'agent-suggested');
    assert.equal(validateTagType('system'), 'system');
    assert.equal(validateTagType('relationship'), 'relationship');
  });

  it('TAG-BODY-002: validateTagType rejects unknown', () => {
    throwsCode(() => validateTagType('auto'), 'TAG_TYPE_INVALID');
    throwsCode(() => validateTagType(''), 'TAG_TYPE_REQUIRED');
  });

  it('TAG-BODY-003: initialStatusForType — user/system → confirmed, agent/relationship → pending', () => {
    assert.equal(initialStatusForType('user'), 'confirmed');
    assert.equal(initialStatusForType('system'), 'confirmed');
    assert.equal(initialStatusForType('agent-suggested'), 'pending');
    assert.equal(initialStatusForType('relationship'), 'pending');
  });

  it('TAG-BODY-004: assertLabel rejects empty/non-string', () => {
    assert.equal(assertLabel('hello'), 'hello');
    throwsCode(() => assertLabel(''), 'TAG_LABEL_REQUIRED');
    throwsCode(() => assertLabel(null), 'TAG_LABEL_REQUIRED');
  });

  it('TAG-BODY-005: normalizeTargetRefs dedups and validates prefix', () => {
    assert.deepEqual(normalizeTargetRefs(['capture:cap-1', 'capture:cap-1', 'material:mat-1']), ['capture:cap-1', 'material:mat-1']);
    throwsCode(() => normalizeTargetRefs(['badformat']), 'TAG_TARGET_REF_INVALID');
    throwsCode(() => normalizeTargetRefs(['unknown:x']), 'TAG_TARGET_REF_TYPE_INVALID');
  });
});

describe('TAG: add', () => {
  it('TAG-001: user tag is created with status=confirmed', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'shade', tag_type: 'user', topic_id: 'spatial-rhythm' } });
    assert.equal(tag.status, 'confirmed');
    assert.equal(tag.label, 'shade');
    assert.equal(tag.tag_type, 'user');
    assert.equal(tag.topic_id, 'spatial-rhythm');
  });

  it('TAG-002: agent-suggested tag is created with status=pending', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'thermal-comfort', tag_type: 'agent-suggested', topic_id: 'spatial-rhythm' } });
    assert.equal(tag.status, 'pending');
    assert.equal(tag.tag_type, 'agent-suggested');
  });

  it('TAG-003: relationship tag is created with status=pending', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'relates:lighting', tag_type: 'relationship', topic_id: 'spatial-rhythm' } });
    assert.equal(tag.status, 'pending');
    assert.equal(tag.tag_type, 'relationship');
  });

  it('TAG-004: default tag_type is user', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'untagged', topic_id: 'spatial-rhythm' } });
    assert.equal(tag.tag_type, 'user');
    assert.equal(tag.status, 'confirmed');
  });

  it('TAG-005: tag uses active topic when topic_id omitted', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'auto-topic' } });
    assert.equal(tag.topic_id, 'spatial-rhythm');
  });

  it('TAG-006: tag fails closed when no topic_id and no active topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Lonely', topic_id: 'lonely' });
    // active topic was auto-set on creation; clear it
    clearActiveTopic(dataRoot);
    throwsCode(() => addTag({ dataRoot, draft: { label: 'orphan' } }), 'ACTIVE_TOPIC_NOT_SET');
  });

  it('TAG-007: tag target_refs preserved', () => {
    const { dataRoot, capture } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'linked', topic_id: 'spatial-rhythm', target_refs: [`capture:${capture.capture_id}`] } });
    assert.deepEqual(tag.target_refs, [`capture:${capture.capture_id}`]);
  });

  it('TAG-008: tag record written with object_type=tag', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'persist', topic_id: 'spatial-rhythm' } });
    const { frontmatter } = readCanonicalMarkdown(join(dataRoot, 'topics', 'spatial-rhythm', 'tags', `${tag.tag_id}.md`));
    assert.equal(frontmatter.object_type, 'tag');
    assert.equal(frontmatter.label, 'persist');
  });
});

describe('TAG: confirm / reject', () => {
  it('TAG-009: confirm transitions pending → confirmed', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'review-me', tag_type: 'agent-suggested', topic_id: 'spatial-rhythm' } });
    const confirmed = confirmTag(dataRoot, tag.tag_id);
    assert.equal(confirmed.status, 'confirmed');
  });

  it('TAG-010: reject transitions pending → rejected', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'nope', tag_type: 'agent-suggested', topic_id: 'spatial-rhythm' } });
    const rejected = rejectTag(dataRoot, tag.tag_id);
    assert.equal(rejected.status, 'rejected');
  });

  it('TAG-011: confirm rejects when status not pending', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'already', topic_id: 'spatial-rhythm' } }); // user → confirmed
    throwsCode(() => confirmTag(dataRoot, tag.tag_id), 'TAG_NOT_PENDING');
  });
});

describe('TAG: list', () => {
  it('TAG-012: list returns tags for active topic when topic_id omitted', () => {
    const { dataRoot } = setupTopicAndCapture();
    addTag({ dataRoot, draft: { label: 'a', topic_id: 'spatial-rhythm' } });
    addTag({ dataRoot, draft: { label: 'b', topic_id: 'spatial-rhythm' } });
    const items = listTags({ dataRoot });
    assert.equal(items.length, 2);
  });

  it('TAG-013: explicit topic_id overrides active topic', () => {
    const { dataRoot } = setupTopicAndCapture();
    createTopic(dataRoot, { title: 'Second', topic_id: 'second-topic' });
    addTag({ dataRoot, draft: { label: 'in-second', topic_id: 'second-topic' } });
    const items = listTags({ dataRoot, topicId: 'second-topic' });
    assert.equal(items.length, 1);
    assert.equal(items[0].label, 'in-second');
  });

  it('TAG-014: missing active topic fails closed on list', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'NoActive', topic_id: 'no-active' });
    clearActiveTopic(dataRoot);
    throwsCode(() => listTags({ dataRoot }), 'ACTIVE_TOPIC_NOT_SET');
  });
});

describe('TAG: projection', () => {
  it('TAG-015: projectTag whitelist — no path leak', () => {
    const tag = { tag_id: 'tag-x', topic_id: 't', label: 'x', tag_type: 'user', status: 'confirmed', visibility: 'local', target_refs: [], created_at: 'now', updated_at: 'now' };
    const out = projectTag(tag);
    assert.deepEqual(Object.keys(out).sort(), ['created_at', 'label', 'status', 'tag_id', 'tag_type', 'target_refs', 'topic_id', 'updated_at', 'visibility'].sort());
  });
});

// ─── DIGEST-PREPARE-001..015 ──────────────────────────────

describe('DIGEST-PREPARE: capture eligibility', () => {
  it('DIGEST-PREPARE-001: text capture is eligible', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_capture_ids.length, 1);
    assert.equal(packet.blocked_capture_ids.length, 0);
  });

  it('DIGEST-PREPARE-002: voice capture is eligible', () => {
    const { dataRoot } = setupTopicAndCapture('voice', { content: 'voice transcript', source_fidelity: 'transcript-only' });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_capture_ids.length, 1);
  });

  it('DIGEST-PREPARE-003: confirmed handwritten capture is eligible', () => {
    const { dataRoot } = setupTopicAndReviewedHandwritten();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_capture_ids.length, 1);
  });

  it('DIGEST-PREPARE-004: needs-review handwritten capture is blocked', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Spatial', topic_id: 'spatial-rhythm' });
    writeActiveTopic(dataRoot, 'spatial-rhythm');
    const imagePath = writeSource(tmp, 'note.jpg', 'fake');
    importHandwrittenPhoto({ dataRoot, draft: { source_file_path: imagePath, content: 'ocr', topic_id: 'spatial-rhythm' } });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_capture_ids.length, 0);
    assert.equal(packet.blocked_capture_ids.length, 1);
  });

  it('DIGEST-PREPARE-005: rejected capture is blocked', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Spatial', topic_id: 'spatial-rhythm' });
    writeActiveTopic(dataRoot, 'spatial-rhythm');
    const cap = addCapture(dataRoot, { input_type: 'text', content: 'will be rejected', topic_id: 'spatial-rhythm', review_status: 'rejected' });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.blocked_capture_ids.length, 1);
    assert.equal(packet.eligible_capture_ids.length, 0);
  });
});

describe('DIGEST-PREPARE: material eligibility', () => {
  it('DIGEST-PREPARE-006: extracted markdown material is eligible', () => {
    const { dataRoot } = setupTopicAndMarkdownMaterial();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_material_ids.length, 1);
  });

  it('DIGEST-PREPARE-007: extracted txt material is eligible', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Spatial', topic_id: 'spatial-rhythm' });
    writeActiveTopic(dataRoot, 'spatial-rhythm');
    const txtPath = writeSource(tmp, 'dump.txt', 'plain text');
    importMaterial({ dataRoot, draft: { source_file_path: txtPath, topic_id: 'spatial-rhythm' } });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_material_ids.length, 1);
  });

  it('DIGEST-PREPARE-008: pending PDF material is listed in pending, not eligible', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Spatial', topic_id: 'spatial-rhythm' });
    writeActiveTopic(dataRoot, 'spatial-rhythm');
    const pdfPath = writeSource(tmp, 'paper.pdf', 'fake-pdf');
    importMaterial({ dataRoot, draft: { source_file_path: pdfPath, topic_id: 'spatial-rhythm' } });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_material_ids.length, 0);
    assert.equal(packet.pending_material_ids.length, 1);
  });

  it('DIGEST-PREPARE-009: pending Image material is excluded from eligible', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Spatial', topic_id: 'spatial-rhythm' });
    writeActiveTopic(dataRoot, 'spatial-rhythm');
    const imagePath = writeSource(tmp, 'photo.jpg', 'fake-image');
    importMaterial({ dataRoot, draft: { source_file_path: imagePath, topic_id: 'spatial-rhythm' } });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    assert.equal(packet.eligible_material_ids.length, 0);
    assert.equal(packet.pending_material_ids.length, 1);
  });
});

describe('DIGEST-PREPARE: packet storage and safety', () => {
  it('DIGEST-PREPARE-010: source packet is saved under reports/digest-source-packets/', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const packetPath = join(dataRoot, 'reports', 'digest-source-packets', `${packet.packet_id}.md`);
    assert.ok(existsSync(packetPath), 'packet file should exist');
  });

  it('DIGEST-PREPARE-011: packet frontmatter contains only counts/ids, no absolute paths', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const packetPath = join(dataRoot, 'reports', 'digest-source-packets', `${packet.packet_id}.md`);
    const raw = readFileSync(packetPath, 'utf8');
    assert.ok(!raw.includes('/tmp/'), 'no absolute /tmp paths');
    assert.ok(!raw.includes('data_root'), 'no data_root leak');
    assert.ok(!raw.includes('config_path'), 'no config_path leak');
  });

  it('DIGEST-PREPARE-012: packet uses active topic when topic_id omitted', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: {} });
    assert.equal(packet.topic_id, 'spatial-rhythm');
  });

  it('DIGEST-PREPARE-013: prepare fails closed when no active topic and no topic_id', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'NoActive', topic_id: 'no-active' });
    clearActiveTopic(dataRoot);
    throwsCode(() => prepareDigest({ dataRoot, draft: {} }), 'ACTIVE_TOPIC_NOT_SET');
  });

  it('DIGEST-PREPARE-014: projection returns only counts, no body content', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const out = projectDigestPacket(packet);
    assert.deepEqual(Object.keys(out).sort(), ['blocked_capture_count', 'eligible_capture_count', 'eligible_material_count', 'packet_id', 'pending_material_count', 'status', 'topic_id'].sort());
  });

  it('DIGEST-PREPARE-015: packet body includes effective capture text for eligible captures', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const packetPath = join(dataRoot, 'reports', 'digest-source-packets', `${packet.packet_id}.md`);
    const raw = readFileSync(packetPath, 'utf8');
    assert.ok(raw.includes('Tree shade'), 'effective text should be in packet body');
  });
});

// ─── DIGEST-001..025 ──────────────────────────────────────

describe('DIGEST: create', () => {
  it('DIGEST-001: digest created from packet eligible captures', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, source_capture_ids: packet.eligible_capture_ids } });
    assert.equal(digest.status, 'draft');
    assert.equal(digest.topic_id, 'spatial-rhythm');
    assert.deepEqual(digest.source_capture_ids, packet.eligible_capture_ids);
  });

  it('DIGEST-002: digest create rejects captures not in packet eligible set', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    throwsCode(() => createDigest({ dataRoot, draft: { packet_id: packet.packet_id, source_capture_ids: ['cap-fake'] } }), 'DIGEST_SOURCE_CAPTURE_NOT_ELIGIBLE');
  });

  it('DIGEST-003: digest create rejects materials not in packet eligible set', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    throwsCode(() => createDigest({ dataRoot, draft: { packet_id: packet.packet_id, source_material_ids: ['mat-fake'] } }), 'DIGEST_SOURCE_MATERIAL_NOT_ELIGIBLE');
  });

  it('DIGEST-004: digest create rejects pending tags', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'pending', tag_type: 'agent-suggested', topic_id: 'spatial-rhythm' } });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    throwsCode(() => createDigest({ dataRoot, draft: { packet_id: packet.packet_id, tags: [tag.tag_id] } }), 'DIGEST_TAG_NOT_CONFIRMED');
  });

  it('DIGEST-005: digest create accepts only confirmed tags', () => {
    const { dataRoot } = setupTopicAndCapture();
    const tag = addTag({ dataRoot, draft: { label: 'confirmed-tag', tag_type: 'user', topic_id: 'spatial-rhythm' } });
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, tags: [tag.tag_id] } });
    assert.deepEqual(digest.tags, [tag.tag_id]);
  });

  it('DIGEST-006: digest create requires packet_id', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => createDigest({ dataRoot, draft: {} }), 'DIGEST_PACKET_REQUIRED');
  });

  it('DIGEST-007: agent_suggestions without text triggers DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    throwsCode(() => createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { agent_suggestions: [{ source: 'agent' }] } } }), 'DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED');
  });

  it('DIGEST-008: agent_suggestions normalized to source=agent-suggested, status=unverified', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { agent_suggestions: [{ text: 'consider X' }] } } });
    assert.equal(digest.sections.agent_suggestions.length, 1);
    assert.equal(digest.sections.agent_suggestions[0].source, 'agent-suggested');
    assert.equal(digest.sections.agent_suggestions[0].status, 'unverified');
  });

  it('DIGEST-009: private_notes stored locally on digest', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { private_notes: ['secret thought'] } } });
    assert.equal(digest.sections.private_notes.length, 1);
  });

  it('DIGEST-010: profile defaults to quick-review', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    assert.equal(digest.profile, 'quick-review');
  });

  it('DIGEST-011: revision_history seeded with revision=1 action=create', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    assert.equal(digest.revision_history.length, 1);
    assert.equal(digest.revision_history[0].action, 'create');
  });
});

describe('DIGEST: revise', () => {
  it('DIGEST-012: digest revise appends to revision_history (append-only)', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const revised = reviseDigest({ dataRoot, digestId: digest.digest_id, draft: { sections: { observations: ['new observation'] } } });
    assert.equal(revised.revision_history.length, 2);
    assert.equal(revised.revision_history[1].action, 'revise');
  });

  it('DIGEST-013: digest revise preserves previous revision entries', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const firstRevision = digest.revision_history[0];
    reviseDigest({ dataRoot, digestId: digest.digest_id, draft: { sections: { observations: ['r2'] } } });
    reviseDigest({ dataRoot, digestId: digest.digest_id, draft: { sections: { observations: ['r3'] } } });
    const finalDigest = getDigest(dataRoot, digest.digest_id);
    assert.equal(finalDigest.revision_history.length, 3);
    assert.deepEqual(finalDigest.revision_history[0], firstRevision);
  });

  it('DIGEST-014: digest revise merges sections (no silent loss)', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { observations: ['first observation'] } } });
    const revised = reviseDigest({ dataRoot, digestId: digest.digest_id, draft: { sections: { observations: ['second observation'] } } });
    assert.equal(revised.sections.observations.length, 2);
  });
});

describe('DIGEST: approve', () => {
  it('DIGEST-015: approve transitions status to approved', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const approved = approveDigest(dataRoot, digest.digest_id);
    assert.equal(approved.status, 'approved');
  });

  it('DIGEST-016: approve appends revision_history entry', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const approved = approveDigest(dataRoot, digest.digest_id);
    assert.equal(approved.revision_history.length, 2);
    assert.equal(approved.revision_history[1].action, 'approve');
  });
});

describe('DIGEST: list and get', () => {
  it('DIGEST-017: list returns digests for active topic when topic_id omitted', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const items = listDigests({ dataRoot });
    assert.equal(items.length, 1);
  });

  it('DIGEST-018: get returns the digest record by id', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const got = getDigest(dataRoot, digest.digest_id);
    assert.equal(got.digest_id, digest.digest_id);
  });

  it('DIGEST-019: get on missing digest fails closed with DIGEST_NOT_FOUND', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => getDigest(dataRoot, 'dig-nonexistent'), 'DIGEST_NOT_FOUND');
  });

  it('DIGEST-020: list projection exposes only safe fields', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id } });
    const items = listDigests({ dataRoot });
    const data = projectDigestsListed('spatial-rhythm', items);
    assert.equal(data.count, 1);
    assert.ok(!('sections' in data.items[0]));
  });
});

describe('DIGEST: render', () => {
  it('DIGEST-021: renderDigestMarkdown produces Markdown with section headers', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { observations: ['shade matters'], next_actions: ['walk at noon'] } } });
    const md = renderDigestMarkdown(digest);
    assert.ok(md.includes('# Digest'));
    assert.ok(md.includes('## Observations'));
    assert.ok(md.includes('- shade matters'));
    assert.ok(md.includes('## Next Actions'));
  });

  it('DIGEST-022: shareable-review render excludes private_notes', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, profile: 'shareable-review', sections: { observations: ['public obs'], private_notes: ['private thought'] } } });
    const md = renderDigestMarkdown(digest);
    assert.ok(md.includes('public obs'));
    assert.ok(!md.includes('private thought'));
    assert.ok(!md.includes('Private Notes'));
  });

  it('DIGEST-023: render does not leak paths, hashes, or internal refs', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { observations: ['x'] } } });
    const rendered = renderDigestForOutput(dataRoot, digest.digest_id);
    assert.ok(!rendered.markdown.includes('/tmp/'));
    assert.ok(!rendered.markdown.includes('sha256'));
    assert.ok(!rendered.markdown.includes('data_root'));
  });

  it('DIGEST-024: render for missing digest fails closed', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => renderDigestForOutput(dataRoot, 'dig-missing'), 'DIGEST_NOT_FOUND');
  });

  it('DIGEST-025: render with explicit profile=shareable-review hides private_notes even when digest.profile is quick-review', () => {
    const { dataRoot } = setupTopicAndCapture();
    const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
    const digest = createDigest({ dataRoot, draft: { packet_id: packet.packet_id, sections: { observations: ['visible'], private_notes: ['hidden'] } } });
    const rendered = renderDigestForOutput(dataRoot, digest.digest_id, { profile: 'shareable-review' });
    assert.ok(rendered.markdown.includes('visible'));
    assert.ok(!rendered.markdown.includes('hidden'));
  });
});

// ─── SCHEDULE-001..020 ────────────────────────────────────

describe('SCHEDULE: add', () => {
  it('SCHEDULE-001: schedule add uses active topic when topic_id omitted', () => {
    const { dataRoot } = setupTopicAndCapture();
    const sched = addSchedule({ dataRoot, draft: { cadence: 'daily' } });
    assert.equal(sched.topic_id, 'spatial-rhythm');
    assert.equal(sched.cadence, 'daily');
    assert.equal(sched.enabled, true);
  });

  it('SCHEDULE-002: schedule add accepts explicit topic_id', () => {
    const { dataRoot } = setupTopicAndCapture();
    createTopic(dataRoot, { title: 'Other', topic_id: 'other-topic' });
    const sched = addSchedule({ dataRoot, draft: { cadence: 'weekly', topic_id: 'other-topic' } });
    assert.equal(sched.topic_id, 'other-topic');
  });

  it('SCHEDULE-003: schedule add fails closed when no topic_id and no active', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'X', topic_id: 'x' });
    clearActiveTopic(dataRoot);
    throwsCode(() => addSchedule({ dataRoot, draft: { cadence: 'daily' } }), 'ACTIVE_TOPIC_NOT_SET');
  });

  it('SCHEDULE-004: schedule add requires cadence', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => addSchedule({ dataRoot, draft: {} }), 'SCHEDULE_CADENCE_REQUIRED');
  });

  it('SCHEDULE-005: schedule add rejects invalid cadence', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => addSchedule({ dataRoot, draft: { cadence: 'hourly' } }), 'SCHEDULE_CADENCE_INVALID');
  });

  it('SCHEDULE-006: schedule add honors explicit next_due_at', () => {
    const { dataRoot } = setupTopicAndCapture();
    const future = '2026-07-01T09:00:00.000Z';
    const sched = addSchedule({ dataRoot, draft: { cadence: 'daily', next_due_at: future } });
    assert.equal(sched.next_due_at, future);
  });
});

describe('SCHEDULE: list and due', () => {
  it('SCHEDULE-007: list returns all schedules (optional topic filter)', () => {
    const { dataRoot } = setupTopicAndCapture();
    createTopic(dataRoot, { title: 'Other', topic_id: 'other-topic' });
    addSchedule({ dataRoot, draft: { cadence: 'daily', topic_id: 'spatial-rhythm' } });
    addSchedule({ dataRoot, draft: { cadence: 'weekly', topic_id: 'other-topic' } });
    const all = listSchedules(dataRoot);
    assert.equal(all.length, 2);
    const filtered = listSchedules(dataRoot, { topicId: 'spatial-rhythm' });
    assert.equal(filtered.length, 1);
  });

  it('SCHEDULE-008: due filters enabled && next_due_at <= at', () => {
    const { dataRoot } = setupTopicAndCapture();
    const past = '2020-01-01T00:00:00.000Z';
    addSchedule({ dataRoot, draft: { cadence: 'daily', next_due_at: past, topic_id: 'spatial-rhythm' } });
    const result = listDue({ dataRoot, at: '2026-06-13T12:00:00.000Z' });
    assert.equal(result.count, 1);
  });

  it('SCHEDULE-009: due excludes schedules with next_due_at after at', () => {
    const { dataRoot } = setupTopicAndCapture();
    const future = '2099-01-01T00:00:00.000Z';
    addSchedule({ dataRoot, draft: { cadence: 'daily', next_due_at: future, topic_id: 'spatial-rhythm' } });
    const result = listDue({ dataRoot, at: '2026-06-13T12:00:00.000Z' });
    assert.equal(result.count, 0);
  });

  it('SCHEDULE-010: due excludes disabled schedules even when due', () => {
    const { dataRoot } = setupTopicAndCapture();
    const past = '2020-01-01T00:00:00.000Z';
    addSchedule({ dataRoot, draft: { cadence: 'daily', next_due_at: past, enabled: false, topic_id: 'spatial-rhythm' } });
    const result = listDue({ dataRoot, at: '2026-06-13T12:00:00.000Z' });
    assert.equal(result.count, 0);
  });

  it('SCHEDULE-011: due defaults to current system time when --at omitted', () => {
    const { dataRoot } = setupTopicAndCapture();
    addSchedule({ dataRoot, draft: { cadence: 'daily', topic_id: 'spatial-rhythm' } });
    const result = listDue({ dataRoot });
    assert.ok(typeof result.at === 'string');
  });

  it('SCHEDULE-012: due rejects invalid --at', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => listDue({ dataRoot, at: 'not-a-date' }), 'SCHEDULE_DATE_INVALID');
  });
});

describe('SCHEDULE: complete', () => {
  it('SCHEDULE-013: complete updates last_completed_at', () => {
    const { dataRoot } = setupTopicAndCapture();
    const sched = addSchedule({ dataRoot, draft: { cadence: 'daily', topic_id: 'spatial-rhythm' } });
    const completed = completeSchedule(dataRoot, sched.schedule_id);
    assert.ok(completed.last_completed_at !== null);
  });

  it('SCHEDULE-014: complete with daily cadence advances next_due_at +1 day', () => {
    const { dataRoot } = setupTopicAndCapture();
    const base = '2026-06-13T09:00:00.000Z';
    const sched = addSchedule({ dataRoot, draft: { cadence: 'daily', next_due_at: base, topic_id: 'spatial-rhythm' } });
    const completed = completeSchedule(dataRoot, sched.schedule_id);
    assert.equal(completed.next_due_at, '2026-06-14T09:00:00.000Z');
  });

  it('SCHEDULE-015: complete with weekly cadence advances next_due_at +7 days', () => {
    const { dataRoot } = setupTopicAndCapture();
    const base = '2026-06-13T09:00:00.000Z';
    const sched = addSchedule({ dataRoot, draft: { cadence: 'weekly', next_due_at: base, topic_id: 'spatial-rhythm' } });
    const completed = completeSchedule(dataRoot, sched.schedule_id);
    assert.equal(completed.next_due_at, '2026-06-20T09:00:00.000Z');
  });

  it('SCHEDULE-016: complete on missing schedule fails closed', () => {
    const { dataRoot } = setupTopicAndCapture();
    throwsCode(() => completeSchedule(dataRoot, 'sch-missing'), 'SCHEDULE_NOT_FOUND');
  });
});

describe('SCHEDULE: body & projection', () => {
  it('SCHEDULE-017: advanceDate advances daily by 1, weekly by 7', () => {
    assert.equal(advanceDate('2026-06-13T09:00:00.000Z', 'daily'), '2026-06-14T09:00:00.000Z');
    assert.equal(advanceDate('2026-06-13T09:00:00.000Z', 'weekly'), '2026-06-20T09:00:00.000Z');
  });

  it('SCHEDULE-018: advanceDate rejects invalid input', () => {
    throwsCode(() => advanceDate('bad', 'daily'), 'SCHEDULE_DATE_INVALID');
  });

  it('SCHEDULE-019: projectSchedulesListed excludes absolute paths', () => {
    const items = [{ schedule_id: 'sch-x', topic_id: 't', cadence: 'daily', next_due_at: '2026-06-14T00:00:00.000Z', digest_profile: 'quick-review', enabled: true, last_completed_at: null, created_at: '2026-06-13T00:00:00.000Z', updated_at: '2026-06-13T00:00:00.000Z', secret_field: 'LEAK', absolute_path: '/tmp/secret' }];
    const out = projectSchedulesListed(items);
    assert.deepEqual(Object.keys(out.items[0]).sort(), ['cadence', 'created_at', 'digest_profile', 'enabled', 'last_completed_at', 'next_due_at', 'schedule_id', 'topic_id', 'updated_at'].sort());
  });

  it('SCHEDULE-020: projectScheduleCompleted returns only safe fields', () => {
    const sched = { schedule_id: 'sch-x', topic_id: 't', last_completed_at: 'now', next_due_at: 'then' };
    const out = projectScheduleCompleted(sched);
    assert.deepEqual(Object.keys(out).sort(), ['last_completed_at', 'next_due_at', 'schedule_id', 'status', 'topic_id'].sort());
  });
});

// ─── REVIEW-LOOP-REGRESSION-001..005 ─────────────────────

describe('REVIEW-LOOP-REGRESSION: frozen runtimes unchanged', () => {
  it('REVIEW-LOOP-REGRESSION-001: capture pending-review contract unchanged (returns safe summaries)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'T', topic_id: 'topic-r1' });
    writeActiveTopic(dataRoot, 'topic-r1');
    const imagePath = writeSource(tmp, 'p.jpg', 'x');
    importHandwrittenPhoto({ dataRoot, draft: { source_file_path: imagePath, content: 'ocr', topic_id: 'topic-r1' } });
    const result = listPendingReview({ dataRoot });
    assert.equal(result.topic_id, 'topic-r1');
    assert.equal(result.items.length, 1);
    const item = result.items[0];
    // v0.1.1 adds `producer` and `write_authorization` to the safe summary so
    // reviewers can see provenance and authorization alongside the existing
    // reduced fields (no OCR text, no paths).
    assert.deepEqual(Object.keys(item).sort(), ['capture_id', 'captured_at', 'input_type', 'producer', 'review_status', 'source_fidelity', 'topic_id', 'write_authorization'].sort());
  });

  it('REVIEW-LOOP-REGRESSION-002: material list public projection still uses unrouted envelope', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'T', topic_id: 'topic-r2' });
    writeActiveTopic(dataRoot, 'topic-r2');
    const mdPath = writeSource(tmp, 'p.md', 'hello');
    importMaterial({ dataRoot, draft: { source_file_path: mdPath, topic_id: 'topic-r2' } });
    const result = listMaterials({ dataRoot, topicId: 'topic-r2' });
    assert.equal(result.topic_id, 'topic-r2');
    assert.equal(result.items.length, 1);
  });

  it('REVIEW-LOOP-REGRESSION-003: capture import (handwritten) still preserves original bytes', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'T', topic_id: 'topic-r3' });
    writeActiveTopic(dataRoot, 'topic-r3');
    const imagePath = writeSource(tmp, 'note.jpg', 'image-bytes-here');
    const cap = importHandwrittenPhoto({ dataRoot, draft: { source_file_path: imagePath, content: 'ocr', topic_id: 'topic-r3' } });
    const stored = readFileSync(join(dataRoot, 'topics', 'topic-r3', 'attachments', `${cap.capture_id}.jpg`), 'utf8');
    assert.equal(stored, 'image-bytes-here');
  });

  it('REVIEW-LOOP-REGRESSION-004: yaml is the only direct dependency', () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'));
    assert.deepEqual(Object.keys(pkg.dependencies), ['yaml']);
    assert.equal(pkg.dependencies.yaml, '2.9.0');
  });

  it('REVIEW-LOOP-REGRESSION-005: source modules do not reference learning-loop private runtime', () => {
    const srcDir = resolve(import.meta.dirname, '../../src');
    const result = execSync(`grep -r "learning-loop" "${srcDir}" || true`, { encoding: 'utf8' });
    assert.equal(result.trim(), '');
  });
});

// ─── CLI integration smoke (subset) ───────────────────────

describe('CLI: tag and schedule integration', () => {
  it('CLI-TAG-001: tag add via CLI succeeds', () => {
    const { configPath } = setupTopicAndCapture();
    const out = runCli(configPath, 'tag add --label cli-tag --topic-id spatial-rhythm');
    assert.equal(out.ok, true);
    assert.equal(out.data.label, 'cli-tag');
    assert.equal(out.data.status, 'confirmed');
  });

  it('CLI-TAG-002: tag list via CLI returns safe envelope', () => {
    const { configPath } = setupTopicAndCapture();
    runCli(configPath, 'tag add --label a --topic-id spatial-rhythm');
    const out = runCli(configPath, 'tag list --topic-id spatial-rhythm');
    assert.equal(out.data.count, 1);
    assert.equal(out.data.items[0].label, 'a');
  });

  it('CLI-SCHEDULE-001: schedule add via CLI succeeds', () => {
    const { configPath } = setupTopicAndCapture();
    const out = runCli(configPath, 'schedule add --cadence daily --topic-id spatial-rhythm');
    assert.equal(out.ok, true);
    assert.equal(out.data.cadence, 'daily');
  });

  it('CLI-SCHEDULE-002: schedule complete via CLI advances next_due_at', () => {
    const { configPath, dataRoot } = setupTopicAndCapture();
    const added = runCli(configPath, 'schedule add --cadence daily --topic-id spatial-rhythm --next-due-at 2026-06-13T09:00:00.000Z');
    const completed = runCli(configPath, `schedule complete --schedule-id ${added.data.schedule_id}`);
    assert.equal(completed.data.next_due_at, '2026-06-14T09:00:00.000Z');
  });

  it('CLI-DIGEST-001: digest prepare → create → approve via CLI', () => {
    const { configPath } = setupTopicAndCapture();
    const packet = runCli(configPath, 'digest prepare --topic-id spatial-rhythm');
    assert.equal(packet.data.eligible_capture_count, 1);
    const draftPath = writeSource(track(makeTemp()), 'draft.json', JSON.stringify({
      packet_id: packet.data.packet_id,
      profile: 'quick-review',
      sections: { observations: ['cli observation'] }
    }));
    const created = runCli(configPath, `digest create --input "${draftPath}"`);
    assert.equal(created.data.status, 'draft');
    const approved = runCli(configPath, `digest approve --digest-id ${created.data.digest_id}`);
    assert.equal(approved.data.status, 'approved');
  });
});

describe('CLI: digest public projection privacy (Phase 6C.1A)', () => {
  const SENTINEL = 'PRIVATE_NOTES_SENTINEL_SHOULD_NOT_LEAK';

  function setupDigestWithPrivateNotes() {
    const { configPath, dataRoot } = setupTopicAndCapture();
    const packet = runCli(configPath, 'digest prepare --topic-id spatial-rhythm');
    const draftPath = writeSource(track(makeTemp()), 'draft.json', JSON.stringify({
      packet_id: packet.data.packet_id,
      profile: 'quick-review',
      sections: {
        observations: ['public observation'],
        private_notes: [SENTINEL]
      }
    }));
    const created = runCli(configPath, `digest create --input "${draftPath}"`);
    return { configPath, dataRoot, digestId: created.data.digest_id, created };
  }

  it('CLI-DIGEST-PRIVACY-001: digest create default public report excludes private_notes', () => {
    const { created } = setupDigestWithPrivateNotes();
    const serialized = JSON.stringify(created);
    assert.ok(!serialized.includes(SENTINEL), 'SENTINEL must not leak in create report');
    assert.ok(!serialized.includes('private_notes'), 'private_notes key must not leak in create report');
    assert.ok(created.data.sections && !Object.keys(created.data.sections).includes('private_notes'));
  });

  it('CLI-DIGEST-PRIVACY-002: digest revise default public report excludes private_notes', () => {
    const { configPath, digestId } = setupDigestWithPrivateNotes();
    const revPath = writeSource(track(makeTemp()), 'rev.json', JSON.stringify({
      sections: { observations: ['added observation'], private_notes: [SENTINEL, 'extra'] }
    }));
    const revised = runCli(configPath, `digest revise --digest-id ${digestId} --input "${revPath}"`);
    const serialized = JSON.stringify(revised);
    assert.ok(!serialized.includes(SENTINEL));
    assert.ok(!serialized.includes('private_notes'));
  });

  it('CLI-DIGEST-PRIVACY-003: digest approve default public report excludes private_notes', () => {
    const { configPath, digestId } = setupDigestWithPrivateNotes();
    const approved = runCli(configPath, `digest approve --digest-id ${digestId}`);
    const serialized = JSON.stringify(approved);
    assert.ok(!serialized.includes(SENTINEL));
    assert.ok(!serialized.includes('private_notes'));
  });

  it('CLI-DIGEST-PRIVACY-004: digest render default excludes private_notes', () => {
    const { configPath, digestId } = setupDigestWithPrivateNotes();
    const rendered = runCli(configPath, `digest render --digest-id ${digestId}`);
    const serialized = JSON.stringify(rendered);
    assert.ok(!serialized.includes(SENTINEL));
    assert.ok(!rendered.data.markdown.includes('Private Notes'));
  });

  it('CLI-DIGEST-PRIVACY-005: digest render --shareable excludes private_notes AND flag is honored', () => {
    const { configPath, digestId } = setupDigestWithPrivateNotes();
    const rendered = runCli(configPath, `digest render --digest-id ${digestId} --shareable`);
    assert.equal(rendered.ok, true);
    assert.equal(rendered.data.profile, 'shareable-review');
    const serialized = JSON.stringify(rendered);
    assert.ok(!serialized.includes(SENTINEL));
    assert.ok(!rendered.data.markdown.includes('Private Notes'));
  });

  it('CLI-DIGEST-PRIVACY-006: digest render --profile quick-review opts into private_notes', () => {
    const { configPath, digestId } = setupDigestWithPrivateNotes();
    const rendered = runCli(configPath, `digest render --digest-id ${digestId} --profile quick-review`);
    assert.equal(rendered.ok, true);
    assert.ok(rendered.data.markdown.includes(SENTINEL));
    assert.ok(rendered.data.markdown.includes('Private Notes'));
  });

  it('CLI-DIGEST-PRIVACY-007: digest render --unknown-flag fails closed', () => {
    const { configPath, digestId } = setupDigestWithPrivateNotes();
    const result = runCli(configPath, `digest render --digest-id ${digestId} --unknown-flag`);
    assert.equal(result.ok, false);
    assert.equal(result.status, 'DIGEST_RENDER_UNKNOWN_FLAG');
  });

  it('CLI-DIGEST-PRIVACY-008: internal storage still preserves private_notes (no storage-layer data loss)', () => {
    const { dataRoot, digestId } = setupDigestWithPrivateNotes();
    const digest = getDigest(dataRoot, digestId);
    assert.ok(digest.sections && Array.isArray(digest.sections.private_notes));
    const serialized = JSON.stringify(digest.sections.private_notes);
    assert.ok(serialized.includes(SENTINEL));
  });
});

describe('CLI: tag add --tag-type contract (Phase 6C.1A)', () => {
  it('CLI-TAG-TYPE-001: tag add --tag-type relationship produces pending relationship tag', () => {
    const { configPath } = setupTopicAndCapture();
    const tag = runCli(configPath, 'tag add --label "see-also" --tag-type relationship --topic-id spatial-rhythm');
    assert.equal(tag.ok, true);
    assert.equal(tag.data.tag_type, 'relationship');
    assert.equal(tag.data.status, 'pending');
  });

  it('CLI-TAG-TYPE-002: tag add --tag-type user (default) still produces confirmed user tag', () => {
    const { configPath } = setupTopicAndCapture();
    const tag = runCli(configPath, 'tag add --label "via-flag" --topic-id spatial-rhythm');
    assert.equal(tag.ok, true);
    assert.equal(tag.data.tag_type, 'user');
    assert.equal(tag.data.status, 'confirmed');
  });

  it('CLI-TAG-TYPE-003: tag add --tag-type system produces confirmed system tag', () => {
    const { configPath } = setupTopicAndCapture();
    const tag = runCli(configPath, 'tag add --label "auto" --tag-type system --topic-id spatial-rhythm');
    assert.equal(tag.ok, true);
    assert.equal(tag.data.tag_type, 'system');
    assert.equal(tag.data.status, 'confirmed');
  });
});
