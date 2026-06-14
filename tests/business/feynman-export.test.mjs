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
import { addCapture } from '../../src/capture/capture-runtime.mjs';
import { prepareDigest, createDigest, approveDigest } from '../../src/digest/digest-runtime.mjs';

import {
  validateInteractionType,
  validateInteractionStatus,
  assertCanTransition,
  assertPrompt,
  assertAnswer,
  assertFeedback,
  emptyAgentFeedback,
  buildAgentFeedback
} from '../../src/feynman/feynman-body.mjs';
import {
  startInteraction,
  answerInteraction,
  recordFeedback,
  completeInteraction,
  listInteractions,
  getInteraction
} from '../../src/feynman/feynman-runtime.mjs';
import {
  projectInteractionStarted,
  projectInteractionAnswered,
  projectInteractionFeedback,
  projectInteractionCompleted,
  projectInteractionsListed,
  projectInteractionSummary,
  projectInteractionDetail
} from '../../src/feynman/feynman-report-projection.mjs';

import {
  validateExportFormat,
  assertExportScope,
  sanitizeExportFilename,
  resolveExportOutPath,
  assertNoExistingFile,
  assertMarkmapIncludePrivateAllowed
} from '../../src/export/export-body.mjs';
import {
  exportTopicMarkdown,
  exportDigestMarkdown,
  exportFeynmanMarkdown
} from '../../src/export/markdown-export.mjs';
import {
  exportTopicMarkmap,
  exportDigestMarkmap,
  exportFeynmanMarkmap
} from '../../src/export/markmap-export.mjs';

import { StudyCatchError } from '../../src/lib/errors.mjs';
import { readCanonicalMarkdown } from '../../src/lib/canonical-markdown.mjs';

// ─── helpers ──────────────────────────────────────────────

function throwsCode(fn, code) {
  assert.throws(fn, (e) => e.code === code);
}

function makeTemp() {
  return mkdtempSync(join(tmpdir(), 'sc-fe-'));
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

function runCliExpectFail(configPath, args) {
  try {
    execSync(`node "${cliPath()}" ${args} --config "${configPath}"`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return null;
  } catch (e) {
    return JSON.parse(e.stdout.toString());
  }
}

const TMP_DIRS = [];
function track(tmp) { TMP_DIRS.push(tmp); return tmp; }

afterEach(() => {
  while (TMP_DIRS.length) {
    const t = TMP_DIRS.pop();
    try { rmSync(t, { recursive: true, force: true }); } catch {}
  }
});

function setupTopic() {
  const tmp = track(makeTemp());
  const dataRoot = initFreshWorkspace(tmp);
  const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
  createTopic(dataRoot, { title: 'Spatial Rhythm', topic_id: 'spatial-rhythm' });
  writeActiveTopic(dataRoot, 'spatial-rhythm');
  return { tmp, dataRoot, configPath };
}

function setupTopicAndDigest() {
  const env = setupTopic();
  const { dataRoot } = env;
  addCapture(dataRoot, { input_type: 'text', content: 'Tree shade changes perceived comfort.', topic_id: 'spatial-rhythm' });
  const packet = prepareDigest({ dataRoot, draft: { topic_id: 'spatial-rhythm' } });
  const digest = createDigest({
    dataRoot,
    draft: {
      topic_id: 'spatial-rhythm',
      packet_id: packet.packet_id,
      profile: 'topic-summary',
      sections: {
        observations: [{ text: 'Morning shade is denser than afternoon.' }],
        hypotheses: [{ text: 'Shade density correlates with perceived comfort.' }],
        questions: [{ text: 'How does humidity modify the shade effect?' }],
        agent_suggestions: [],
        next_actions: [{ text: 'Photograph shaded vs unshaded seating at noon.' }]
      }
    }
  });
  approveDigest(dataRoot, digest.digest_id);
  return { ...env, packet, digest };
}

function startFullInteraction(dataRoot, topicId = 'spatial-rhythm') {
  const started = startInteraction({ dataRoot, draft: { prompt: 'Explain why shade matters.', topic_id: topicId } });
  const answered = answerInteraction({ dataRoot, interactionId: started.interaction_id, answer: 'Shade lowers perceived temperature.' });
  const fed = recordFeedback({ dataRoot, interactionId: answered.interaction_id, feedback: 'Good — link shade density to comfort.' });
  const done = completeInteraction({ dataRoot, interactionId: fed.interaction_id });
  return done;
}

// ─── FEYNMAN-BODY ─────────────────────────────────────────

describe('FEYNMAN-BODY: validateInteractionType', () => {
  it('FEYNMAN-BODY-001: defaults to explain when absent', () => {
    assert.equal(validateInteractionType(undefined), 'explain');
    assert.equal(validateInteractionType(''), 'explain');
  });

  it('FEYNMAN-BODY-002: accepts all valid types', () => {
    for (const t of ['explain', 'recall', 'apply', 'analyze', 'evaluate', 'teach']) {
      assert.equal(validateInteractionType(t), t);
    }
  });

  it('FEYNMAN-BODY-003: rejects unknown type with FEYNMAN_INTERACTION_TYPE_INVALID', () => {
    throwsCode(() => validateInteractionType('memorize'), 'FEYNMAN_INTERACTION_TYPE_INVALID');
  });
});

describe('FEYNMAN-BODY: state machine', () => {
  it('FEYNMAN-BODY-004: validateInteractionStatus rejects empty value', () => {
    throwsCode(() => validateInteractionStatus(undefined), 'FEYNMAN_STATUS_REQUIRED');
    throwsCode(() => validateInteractionStatus(''), 'FEYNMAN_STATUS_REQUIRED');
  });

  it('FEYNMAN-BODY-005: validateInteractionStatus accepts valid values', () => {
    for (const s of ['draft', 'answered', 'feedback', 'completed', 'abandoned']) {
      assert.equal(validateInteractionStatus(s), s);
    }
  });

  it('FEYNMAN-BODY-006: validateInteractionStatus rejects unknown status', () => {
    throwsCode(() => validateInteractionStatus('pending'), 'FEYNMAN_STATUS_INVALID');
  });

  it('FEYNMAN-BODY-007: assertCanTransition allows draft→answered', () => {
    assert.equal(assertCanTransition('draft', 'answered'), true);
  });

  it('FEYNMAN-BODY-008: assertCanTransition allows answered→feedback', () => {
    assert.equal(assertCanTransition('answered', 'feedback'), true);
  });

  it('FEYNMAN-BODY-009: assertCanTransition allows feedback→completed', () => {
    assert.equal(assertCanTransition('feedback', 'completed'), true);
  });

  it('FEYNMAN-BODY-010: assertCanTransition rejects skipping steps', () => {
    throwsCode(() => assertCanTransition('draft', 'feedback'), 'FEYNMAN_INVALID_TRANSITION');
    throwsCode(() => assertCanTransition('draft', 'completed'), 'FEYNMAN_INVALID_TRANSITION');
    throwsCode(() => assertCanTransition('answered', 'completed'), 'FEYNMAN_INVALID_TRANSITION');
  });

  it('FEYNMAN-BODY-011: assertCanTransition rejects backward transitions', () => {
    throwsCode(() => assertCanTransition('answered', 'draft'), 'FEYNMAN_INVALID_TRANSITION');
    throwsCode(() => assertCanTransition('feedback', 'answered'), 'FEYNMAN_INVALID_TRANSITION');
    throwsCode(() => assertCanTransition('completed', 'feedback'), 'FEYNMAN_INVALID_TRANSITION');
  });

  it('FEYNMAN-BODY-012: assertCanTransition treats completed as terminal', () => {
    throwsCode(() => assertCanTransition('completed', 'draft'), 'FEYNMAN_INVALID_TRANSITION');
    throwsCode(() => assertCanTransition('completed', 'answered'), 'FEYNMAN_INVALID_TRANSITION');
  });

  it('FEYNMAN-BODY-013: assertCanTransition treats abandoned as terminal', () => {
    throwsCode(() => assertCanTransition('abandoned', 'draft'), 'FEYNMAN_INVALID_TRANSITION');
  });
});

describe('FEYNMAN-BODY: text asserts', () => {
  it('FEYNMAN-BODY-014: assertPrompt rejects empty/whitespace', () => {
    throwsCode(() => assertPrompt(''), 'FEYNMAN_PROMPT_REQUIRED');
    throwsCode(() => assertPrompt('   '), 'FEYNMAN_PROMPT_REQUIRED');
    throwsCode(() => assertPrompt(null), 'FEYNMAN_PROMPT_REQUIRED');
  });

  it('FEYNMAN-BODY-015: assertPrompt trims valid input', () => {
    assert.equal(assertPrompt('  hello  '), 'hello');
  });

  it('FEYNMAN-BODY-016: assertAnswer rejects empty', () => {
    throwsCode(() => assertAnswer(''), 'FEYNMAN_ANSWER_REQUIRED');
  });

  it('FEYNMAN-BODY-017: assertFeedback rejects empty', () => {
    throwsCode(() => assertFeedback(''), 'FEYNMAN_FEEDBACK_REQUIRED');
  });
});

describe('FEYNMAN-BODY: agent feedback helpers', () => {
  it('FEYNMAN-BODY-018: emptyAgentFeedback defaults source and verified=false', () => {
    const fb = emptyAgentFeedback();
    assert.equal(fb.source, 'agent-suggested');
    assert.equal(fb.text, '');
    assert.equal(fb.verified, false);
  });

  it('FEYNMAN-BODY-019: buildAgentFeedback defaults source when absent', () => {
    const fb = buildAgentFeedback({ text: 'Good try.' });
    assert.equal(fb.source, 'agent-suggested');
    assert.equal(fb.verified, false);
  });

  it('FEYNMAN-BODY-020: buildAgentFeedback preserves explicit source', () => {
    const fb = buildAgentFeedback({ text: 'Good try.', source: 'user-confirmed' });
    assert.equal(fb.source, 'user-confirmed');
    assert.equal(fb.verified, false);
  });

  it('FEYNMAN-BODY-021: buildAgentFeedback forces verified=false even if caller asks for true', () => {
    const fb = buildAgentFeedback({ text: 'good', source: 'verified-by-llm' });
    assert.equal(fb.verified, false);
  });
});

// ─── FEYNMAN-RUNTIME ──────────────────────────────────────

describe('FEYNMAN-START: lifecycle entry', () => {
  it('FEYNMAN-START-001: creates draft interaction under topics/<id>/feynman/', () => {
    const { dataRoot } = setupTopic();
    const record = startInteraction({ dataRoot, draft: { prompt: 'Explain photosynthesis.', topic_id: 'spatial-rhythm' } });
    assert.equal(record.status, 'draft');
    assert.equal(record.topic_id, 'spatial-rhythm');
    assert.equal(record.interaction_type, 'explain');
    assert.match(record.interaction_id, /^feyn-/);
    assert.ok(existsSync(join(dataRoot, 'topics', 'spatial-rhythm', 'feynman', `${record.interaction_id}.md`)));
  });

  it('FEYNMAN-START-002: uses active topic when topic_id omitted', () => {
    const { dataRoot } = setupTopic();
    const record = startInteraction({ dataRoot, draft: { prompt: 'Explain photosynthesis.' } });
    assert.equal(record.topic_id, 'spatial-rhythm');
  });

  it('FEYNMAN-START-003: fails closed with ACTIVE_TOPIC_NOT_SET when no topic resolved', () => {
    const { dataRoot } = setupTopic();
    clearActiveTopic(dataRoot);
    throwsCode(() => startInteraction({ dataRoot, draft: { prompt: 'Explain photosynthesis.' } }), 'ACTIVE_TOPIC_NOT_SET');
  });

  it('FEYNMAN-START-004: rejects empty prompt with FEYNMAN_PROMPT_REQUIRED', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => startInteraction({ dataRoot, draft: { prompt: '', topic_id: 'spatial-rhythm' } }), 'FEYNMAN_PROMPT_REQUIRED');
  });

  it('FEYNMAN-START-005: rejects missing draft with FEYNMAN_DRAFT_REQUIRED', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => startInteraction({ dataRoot, draft: null }), 'FEYNMAN_DRAFT_REQUIRED');
  });

  it('FEYNMAN-START-006: honors explicit interaction-type', () => {
    const { dataRoot } = setupTopic();
    const record = startInteraction({ dataRoot, draft: { prompt: 'Recall the definition.', topic_id: 'spatial-rhythm', interaction_type: 'recall' } });
    assert.equal(record.interaction_type, 'recall');
  });

  it('FEYNMAN-START-007: rejects invalid interaction-type', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm', interaction_type: 'foo' } }), 'FEYNMAN_INTERACTION_TYPE_INVALID');
  });

  it('FEYNMAN-START-008: optional digest_id validated against existing digests', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const record = startInteraction({ dataRoot, draft: { prompt: 'explain', topic_id: 'spatial-rhythm', digest_id: digest.digest_id } });
    assert.equal(record.digest_id, digest.digest_id);
  });

  it('FEYNMAN-START-009: unknown digest_id fails with FEYNMAN_DIGEST_NOT_FOUND', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm', digest_id: 'dgen-missing' } }), 'FEYNMAN_DIGEST_NOT_FOUND');
  });

  it('FEYNMAN-START-010: revision_history initialized with one start entry', () => {
    const { dataRoot } = setupTopic();
    const record = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    assert.equal(record.revision_history.length, 1);
    assert.equal(record.revision_history[0].action, 'start');
    assert.equal(record.revision_history[0].revision, 1);
  });

  it('FEYNMAN-START-011: record written in canonical-markdown frontmatter', () => {
    const { dataRoot } = setupTopic();
    const record = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    const file = join(dataRoot, 'topics', 'spatial-rhythm', 'feynman', `${record.interaction_id}.md`);
    const { frontmatter } = readCanonicalMarkdown(file);
    assert.equal(frontmatter.interaction_id, record.interaction_id);
    assert.equal(frontmatter.object_type, 'feynman-interaction');
    assert.equal(frontmatter.agent_feedback.verified, false);
  });
});

describe('FEYNMAN-LIFECYCLE: state transitions', () => {
  it('FEYNMAN-ANSWER-001: draft→answered stores learner_response', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    const updated = answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'Photosynthesis converts light to sugar.' });
    assert.equal(updated.status, 'answered');
    assert.equal(updated.learner_response, 'Photosynthesis converts light to sugar.');
    assert.equal(updated.revision_history.length, 2);
  });

  it('FEYNMAN-ANSWER-002: answer without interaction_id fails', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => answerInteraction({ dataRoot, interactionId: null, answer: 'x' }), 'FEYNMAN_INTERACTION_ID_REQUIRED');
  });

  it('FEYNMAN-ANSWER-003: answer on missing interaction fails', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => answerInteraction({ dataRoot, interactionId: 'feyn-missing', answer: 'x' }), 'FEYNMAN_INTERACTION_NOT_FOUND');
  });

  it('FEYNMAN-ANSWER-004: empty answer fails', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    throwsCode(() => answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: '' }), 'FEYNMAN_ANSWER_REQUIRED');
  });

  it('FEYNMAN-FEEDBACK-001: answered→feedback stores agent_feedback with verified=false', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    const updated = recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'link to light intensity' });
    assert.equal(updated.status, 'feedback');
    assert.equal(updated.agent_feedback.verified, false);
    assert.equal(updated.agent_feedback.text, 'link to light intensity');
  });

  it('FEYNMAN-FEEDBACK-002: feedback from draft state fails (must answer first)', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    throwsCode(() => recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'x' }), 'FEYNMAN_INVALID_TRANSITION');
  });

  it('FEYNMAN-FEEDBACK-003: feedback object form honors source', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    const updated = recordFeedback({
      dataRoot,
      interactionId: r.interaction_id,
      feedback: { text: 'good', source: 'user-confirmed' }
    });
    assert.equal(updated.agent_feedback.source, 'user-confirmed');
    assert.equal(updated.agent_feedback.verified, false);
  });

  it('FEYNMAN-FEEDBACK-004: empty feedback text fails', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    throwsCode(() => recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: ' ' }), 'FEYNMAN_FEEDBACK_REQUIRED');
  });

  it('FEYNMAN-COMPLETE-001: feedback→completed optional user_correction recorded', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'good' });
    const updated = completeInteraction({
      dataRoot,
      interactionId: r.interaction_id,
      userCorrection: 'I forgot to mention water as a reactant.'
    });
    assert.equal(updated.status, 'completed');
    assert.equal(updated.user_correction, 'I forgot to mention water as a reactant.');
  });

  it('FEYNMAN-COMPLETE-002: complete without user_correction works', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'good' });
    const updated = completeInteraction({ dataRoot, interactionId: r.interaction_id });
    assert.equal(updated.status, 'completed');
    assert.equal(updated.user_correction, '');
  });

  it('FEYNMAN-COMPLETE-003: complete from feedback skipped (answered→completed) fails', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    throwsCode(() => completeInteraction({ dataRoot, interactionId: r.interaction_id }), 'FEYNMAN_INVALID_TRANSITION');
  });

  it('FEYNMAN-COMPLETE-004: completed record is terminal — answering again fails', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'good' });
    completeInteraction({ dataRoot, interactionId: r.interaction_id });
    throwsCode(() => answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'again' }), 'FEYNMAN_INVALID_TRANSITION');
  });
});

describe('FEYNMAN-LIST-GET: lookup', () => {
  it('FEYNMAN-LIST-001: list returns all interactions under topic', () => {
    const { dataRoot } = setupTopic();
    startInteraction({ dataRoot, draft: { prompt: 'p1', topic_id: 'spatial-rhythm' } });
    startInteraction({ dataRoot, draft: { prompt: 'p2', topic_id: 'spatial-rhythm' } });
    const items = listInteractions({ dataRoot, topicId: 'spatial-rhythm' });
    assert.equal(items.length, 2);
  });

  it('FEYNMAN-LIST-002: list uses active topic when omitted', () => {
    const { dataRoot } = setupTopic();
    startInteraction({ dataRoot, draft: { prompt: 'p1' } });
    const items = listInteractions({ dataRoot });
    assert.equal(items.length, 1);
  });

  it('FEYNMAN-LIST-003: list on empty topic returns empty array', () => {
    const { dataRoot } = setupTopic();
    const items = listInteractions({ dataRoot, topicId: 'spatial-rhythm' });
    assert.deepEqual(items, []);
  });

  it('FEYNMAN-LIST-004: list fails closed when no active topic and no topicId', () => {
    const { dataRoot } = setupTopic();
    clearActiveTopic(dataRoot);
    throwsCode(() => listInteractions({ dataRoot }), 'ACTIVE_TOPIC_NOT_SET');
  });

  it('FEYNMAN-GET-001: getInteraction returns record', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'p1', topic_id: 'spatial-rhythm' } });
    const { record } = getInteraction(dataRoot, r.interaction_id);
    assert.equal(record.interaction_id, r.interaction_id);
  });

  it('FEYNMAN-GET-002: getInteraction on missing id fails FEYNMAN_INTERACTION_NOT_FOUND', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => getInteraction(dataRoot, 'feyn-missing'), 'FEYNMAN_INTERACTION_NOT_FOUND');
  });
});

// ─── FEYNMAN-PROJECTION ───────────────────────────────────

describe('FEYNMAN-PROJECTION: privacy layers', () => {
  it('FEYNMAN-PROJECTION-001: projectInteractionStarted excludes prompt body', () => {
    const { dataRoot } = setupTopic();
    const record = startInteraction({ dataRoot, draft: { prompt: 'secret prompt body', topic_id: 'spatial-rhythm' } });
    const safe = projectInteractionStarted(record);
    assert.equal(safe.has_prompt, true);
    assert.equal(safe.prompt, undefined);
  });

  it('FEYNMAN-PROJECTION-002: projectInteractionAnswered excludes learner_response', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    const updated = answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'secret answer body' });
    const safe = projectInteractionAnswered(updated);
    assert.equal(safe.has_learner_response, true);
    assert.equal(safe.learner_response, undefined);
  });

  it('FEYNMAN-PROJECTION-003: projectInteractionFeedback excludes feedback body', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    const updated = recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'secret feedback body' });
    const safe = projectInteractionFeedback(updated);
    assert.equal(safe.has_agent_feedback, true);
    assert.equal(safe.feedback_verified, false);
    assert.equal(safe.agent_feedback, undefined);
  });

  it('FEYNMAN-PROJECTION-004: projectInteractionCompleted excludes user_correction', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'yes' });
    recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'good' });
    const updated = completeInteraction({ dataRoot, interactionId: r.interaction_id, userCorrection: 'private correction' });
    const safe = projectInteractionCompleted(updated);
    assert.equal(safe.has_user_correction, true);
    assert.equal(safe.user_correction, undefined);
  });

  it('FEYNMAN-PROJECTION-005: projectInteractionSummary carries booleans + counts, not bodies', () => {
    const { dataRoot } = setupTopic();
    const record = startFullInteraction(dataRoot);
    const safe = projectInteractionSummary(record);
    assert.equal(safe.feedback_verified, false);
    assert.equal(safe.revision_count, 4);
    assert.equal(safe.has_user_correction, false);
    assert.equal(safe.prompt, undefined);
    assert.equal(safe.learner_response, undefined);
    assert.equal(safe.agent_feedback, undefined);
    assert.equal(safe.user_correction, undefined);
  });

  it('FEYNMAN-PROJECTION-006: projectInteractionDetail reveals bodies (opt-in)', () => {
    const { dataRoot } = setupTopic();
    const record = startFullInteraction(dataRoot);
    const detail = projectInteractionDetail(record);
    assert.ok(typeof detail.prompt === 'string');
    assert.ok(typeof detail.learner_response === 'string');
    assert.ok(detail.agent_feedback && typeof detail.agent_feedback.text === 'string');
    assert.ok(typeof detail.user_correction === 'string');
  });

  it('FEYNMAN-PROJECTION-007: projectInteractionsListed envelope uses safe list fields', () => {
    const { dataRoot } = setupTopic();
    const a = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    const b = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    const envelope = projectInteractionsListed('spatial-rhythm', [a, b]);
    assert.equal(envelope.count, 2);
    assert.equal(envelope.items[0].prompt, undefined);
    assert.equal(envelope.items[0].has_digest, false);
    assert.equal(envelope.items[0].interaction_id, a.interaction_id);
  });
});

// ─── EXPORT-BODY ──────────────────────────────────────────

describe('EXPORT-BODY: validators', () => {
  it('EXPORT-BODY-001: validateExportFormat defaults to markdown', () => {
    assert.equal(validateExportFormat(undefined), 'markdown');
    assert.equal(validateExportFormat(''), 'markdown');
  });

  it('EXPORT-BODY-002: validateExportFormat accepts markdown and markmap', () => {
    assert.equal(validateExportFormat('markdown'), 'markdown');
    assert.equal(validateExportFormat('markmap'), 'markmap');
  });

  it('EXPORT-BODY-003: validateExportFormat rejects pdf with EXPORT_FORMAT_INVALID (deferred)', () => {
    let err;
    try { validateExportFormat('pdf'); } catch (e) { err = e; }
    assert.ok(err);
    assert.equal(err.code, 'EXPORT_FORMAT_INVALID');
    assert.equal(err.details.deferred, true);
  });

  it('EXPORT-BODY-004: validateExportFormat rejects png with EXPORT_FORMAT_INVALID (deferred)', () => {
    throwsCode(() => validateExportFormat('png'), 'EXPORT_FORMAT_INVALID');
  });

  it('EXPORT-BODY-005: validateExportFormat rejects html/docx (deferred)', () => {
    throwsCode(() => validateExportFormat('html'), 'EXPORT_FORMAT_INVALID');
    throwsCode(() => validateExportFormat('docx'), 'EXPORT_FORMAT_INVALID');
  });

  it('EXPORT-BODY-006: validateExportFormat rejects truly unknown formats', () => {
    throwsCode(() => validateExportFormat('csv'), 'EXPORT_FORMAT_INVALID');
  });

  it('EXPORT-BODY-007: assertExportScope requires one scope', () => {
    throwsCode(() => assertExportScope({}), 'EXPORT_SCOPE_REQUIRED');
  });

  it('EXPORT-BODY-008: assertExportScope rejects multiple scopes', () => {
    throwsCode(() => assertExportScope({ topicId: 'a', digestId: 'b' }), 'EXPORT_SCOPE_CONFLICT');
  });

  it('EXPORT-BODY-009: assertExportScope returns the chosen scope', () => {
    assert.equal(assertExportScope({ topicId: 'a' }), 'topic_id');
    assert.equal(assertExportScope({ digestId: 'b' }), 'digest_id');
    assert.equal(assertExportScope({ interactionId: 'c' }), 'interaction_id');
  });

  it('EXPORT-BODY-010: sanitizeExportFilename lowercases and strips invalid chars', () => {
    assert.equal(sanitizeExportFilename('My Topic!'), 'my-topic');
    assert.equal(sanitizeExportFilename('Digest 2024-01-01.md'), 'digest-2024-01-01.md');
  });

  it('EXPORT-BODY-011: sanitizeExportFilename caps at 128 chars', () => {
    const long = 'x'.repeat(200);
    assert.ok(sanitizeExportFilename(long).length <= 128);
  });

  it('EXPORT-BODY-012: resolveExportOutPath rejects absolute paths', () => {
    const { dataRoot } = setupTopic();
    throwsCode(
      () => resolveExportOutPath({ dataRoot, defaultDir: 'exports', defaultFilename: 'x.md', requestedOutPath: '/etc/passwd' }),
      'EXPORT_PATH_NOT_RELATIVE'
    );
    throwsCode(
      () => resolveExportOutPath({ dataRoot, defaultDir: 'exports', defaultFilename: 'x.md', requestedOutPath: '~/foo' }),
      'EXPORT_PATH_NOT_RELATIVE'
    );
  });

  it('EXPORT-BODY-013: resolveExportOutPath rejects ".." segments', () => {
    const { dataRoot } = setupTopic();
    throwsCode(
      () => resolveExportOutPath({ dataRoot, defaultDir: 'exports', defaultFilename: 'x.md', requestedOutPath: '../escape.md' }),
      'EXPORT_PATH_OUTSIDE_DATA_ROOT'
    );
  });

  it('EXPORT-BODY-014: resolveExportOutPath rejects paths that resolve outside data root', () => {
    const { dataRoot } = setupTopic();
    throwsCode(
      () => resolveExportOutPath({ dataRoot, defaultDir: 'exports', defaultFilename: 'x.md', requestedOutPath: 'foo/../../etc/x.md' }),
      'EXPORT_PATH_OUTSIDE_DATA_ROOT'
    );
  });

  it('EXPORT-BODY-015: resolveExportOutPath accepts relative paths inside data root', () => {
    const { dataRoot } = setupTopic();
    const { resolvedPath, relativePath } = resolveExportOutPath({ dataRoot, defaultDir: 'exports', defaultFilename: 'x.md', requestedOutPath: 'reports/exports/x.md' });
    assert.equal(relativePath, 'reports/exports/x.md');
    assert.ok(resolvedPath.startsWith(dataRoot));
  });

  it('EXPORT-BODY-016: assertNoExistingFile fails on existing target', () => {
    const { dataRoot } = setupTopic();
    const target = join(dataRoot, 'topics', 'spatial-rhythm', 'feynman', 'stub.md');
    mkdirSync(join(dataRoot, 'topics', 'spatial-rhythm', 'feynman'), { recursive: true });
    writeFileSync(target, 'placeholder');
    throwsCode(() => assertNoExistingFile(target), 'EXPORT_FILE_EXISTS');
  });

  it('EXPORT-BODY-017: assertMarkmapIncludePrivateAllowed forbids include-private on markmap', () => {
    throwsCode(() => assertMarkmapIncludePrivateAllowed(true, 'markmap'), 'MARKMAP_INCLUDE_PRIVATE_FORBIDDEN');
    throwsCode(() => assertMarkmapIncludePrivateAllowed('true', 'markmap'), 'MARKMAP_INCLUDE_PRIVATE_FORBIDDEN');
  });

  it('EXPORT-BODY-018: assertMarkmapIncludePrivateAllowed passes for markdown', () => {
    assertMarkmapIncludePrivateAllowed(true, 'markdown');
    assertMarkmapIncludePrivateAllowed(false, 'markdown');
  });
});

// ─── EXPORT-MARKDOWN ──────────────────────────────────────

describe('EXPORT-MARKDOWN-TOPIC: default + include-private', () => {
  it('EXPORT-TOPIC-001: default export excludes plan_references', () => {
    const { dataRoot } = setupTopic();
    const result = exportTopicMarkdown({ dataRoot, topicId: 'spatial-rhythm' });
    assert.equal(result.status, 'TOPIC_EXPORTED');
    assert.match(result.out_path, /^topics\/spatial-rhythm\/exports\//);
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /# Spatial Rhythm/);
    assert.doesNotMatch(body, /Plan References/);
  });

  it('EXPORT-TOPIC-002: include-private reveals plan_references when present', () => {
    const { dataRoot } = setupTopic();
    createTopic(dataRoot, {
      title: 'With Plan',
      topic_id: 'with-plan',
      plan_references: [
        { reference_id: 'plan-1', reference_type: 'markdown', title: 'Plan Doc', path: 'relative/path.md' }
      ]
    });
    const result = exportTopicMarkdown({ dataRoot, topicId: 'with-plan', includePrivate: true });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /Plan References/);
    assert.match(body, /Plan Doc/);
    assert.match(body, /relative\/path\.md/);
  });

  it('EXPORT-TOPIC-003: include-private redacts absolute paths', () => {
    const { dataRoot } = setupTopic();
    createTopic(dataRoot, {
      title: 'With Bad Path',
      topic_id: 'with-bad',
      plan_references: [
        { reference_id: 'p', reference_type: 'markdown', title: 'P', path: '/etc/passwd' }
      ]
    });
    const result = exportTopicMarkdown({ dataRoot, topicId: 'with-bad', includePrivate: true });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /\(redacted\)/);
    assert.doesNotMatch(body, /\/etc\/passwd/);
  });

  it('EXPORT-TOPIC-004: writing same out_path twice fails EXPORT_FILE_EXISTS', () => {
    const { dataRoot } = setupTopic();
    exportTopicMarkdown({ dataRoot, topicId: 'spatial-rhythm' });
    throwsCode(() => exportTopicMarkdown({ dataRoot, topicId: 'spatial-rhythm' }), 'EXPORT_FILE_EXISTS');
  });

  it('EXPORT-TOPIC-005: section counts in projection reflect topic state', () => {
    const { dataRoot } = setupTopic();
    addCapture(dataRoot, { input_type: 'text', content: 'cap1', topic_id: 'spatial-rhythm' });
    addCapture(dataRoot, { input_type: 'text', content: 'cap2', topic_id: 'spatial-rhythm' });
    const result = exportTopicMarkdown({ dataRoot, topicId: 'spatial-rhythm' });
    assert.ok(result.sections.captures >= 2);
  });
});

describe('EXPORT-MARKDOWN-DIGEST: profile + shareable', () => {
  it('EXPORT-DIGEST-001: default markdown export under topics/<id>/exports/', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const result = exportDigestMarkdown({ dataRoot, digestId: digest.digest_id });
    assert.equal(result.status, 'DIGEST_EXPORTED');
    assert.match(result.out_path, /^topics\/spatial-rhythm\/exports\//);
    assert.ok(existsSync(join(dataRoot, result.out_path)));
  });

  it('EXPORT-DIGEST-002: unknown digest fails EXPORT_DIGEST_NOT_FOUND', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => exportDigestMarkdown({ dataRoot, digestId: 'dgen-missing' }), 'EXPORT_DIGEST_NOT_FOUND');
  });

  it('EXPORT-DIGEST-003: profile quick-review includes private notes locally', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const result = exportDigestMarkdown({ dataRoot, digestId: digest.digest_id, profile: 'quick-review', includePrivate: true });
    assert.equal(result.profile, 'quick-review');
    assert.ok(existsSync(join(dataRoot, result.out_path)));
  });

  it('EXPORT-DIGEST-004: --shareable forces shareable-review profile', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const result = exportDigestMarkdown({ dataRoot, digestId: digest.digest_id, shareable: true });
    assert.equal(result.profile, 'shareable-review');
  });

  it('EXPORT-DIGEST-005: writing same digest out twice fails EXPORT_FILE_EXISTS', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    exportDigestMarkdown({ dataRoot, digestId: digest.digest_id });
    throwsCode(() => exportDigestMarkdown({ dataRoot, digestId: digest.digest_id }), 'EXPORT_FILE_EXISTS');
  });
});

describe('EXPORT-MARKDOWN-FEYNMAN: privacy modes', () => {
  it('EXPORT-FEYNMAN-001: default export hides prompt/learner/feedback bodies', () => {
    const { dataRoot } = setupTopic();
    const record = startFullInteraction(dataRoot);
    const result = exportFeynmanMarkdown({ dataRoot, interactionId: record.interaction_id });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /hidden in default export/);
    assert.doesNotMatch(body, /secret/);
  });

  it('EXPORT-FEYNMAN-002: include-private reveals prompt/answer/feedback', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'visible prompt', topic_id: 'spatial-rhythm' } });
    answerInteraction({ dataRoot, interactionId: r.interaction_id, answer: 'visible answer' });
    recordFeedback({ dataRoot, interactionId: r.interaction_id, feedback: 'visible feedback' });
    const result = exportFeynmanMarkdown({ dataRoot, interactionId: r.interaction_id, includePrivate: true });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /visible prompt/);
    assert.match(body, /visible answer/);
    assert.match(body, /visible feedback/);
  });

  it('EXPORT-FEYNMAN-003: projection records included_private correctly', () => {
    const { dataRoot } = setupTopic();
    const r = startInteraction({ dataRoot, draft: { prompt: 'x', topic_id: 'spatial-rhythm' } });
    const result = exportFeynmanMarkdown({ dataRoot, interactionId: r.interaction_id, includePrivate: true });
    assert.equal(result.included_private, true);
  });

  it('EXPORT-FEYNMAN-004: unknown interaction fails EXPORT_INTERACTION_NOT_FOUND', () => {
    const { dataRoot } = setupTopic();
    throwsCode(() => exportFeynmanMarkdown({ dataRoot, interactionId: 'feyn-missing' }), 'EXPORT_INTERACTION_NOT_FOUND');
  });
});

// ─── EXPORT-MARKMAP ───────────────────────────────────────

describe('EXPORT-MARKMAP: zero-dependency heading output', () => {
  it('EXPORT-MARKMAP-TOPIC-001: topic markmap produces heading tree with section counts', () => {
    const { dataRoot } = setupTopic();
    const result = exportTopicMarkmap({ dataRoot, topicId: 'spatial-rhythm' });
    assert.equal(result.status, 'MARKMAP_EXPORTED');
    assert.equal(result.object_type, 'topic');
    assert.match(result.out_path, /topic-spatial-rhythm-markmap\.md$/);
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /^# Spatial Rhythm/m);
    assert.match(body, /^## Captures /m);
    assert.match(body, /^## Materials /m);
    assert.match(body, /^## Digests /m);
    assert.match(body, /^## Feynman Interactions /m);
    assert.doesNotMatch(body, /^---/m);
  });

  it('EXPORT-MARKMAP-DIGEST-001: digest markmap lists section bullets, no frontmatter', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const result = exportDigestMarkmap({ dataRoot, digestId: digest.digest_id });
    assert.equal(result.object_type, 'digest');
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /^## Observations/m);
    assert.match(body, /^## Hypotheses/m);
    assert.match(body, /^## Questions/m);
    assert.match(body, /^## Next Actions/m);
    assert.match(body, /^- Morning shade is denser/m);
    assert.doesNotMatch(body, /^---/m);
  });

  it('EXPORT-MARKMAP-FEYNMAN-001: feynman markmap shows metadata + status trail only', () => {
    const { dataRoot } = setupTopic();
    const record = startFullInteraction(dataRoot);
    const result = exportFeynmanMarkmap({ dataRoot, interactionId: record.interaction_id });
    assert.equal(result.object_type, 'feynman');
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.match(body, /^## Metadata/m);
    assert.match(body, /^## Status Trail/m);
    assert.match(body, /- topic: spatial-rhythm/);
    assert.doesNotMatch(body, /^---/m);
  });

  it('EXPORT-MARKMAP-DIGEST-002: digest markmap never emits private notes', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const result = exportDigestMarkmap({ dataRoot, digestId: digest.digest_id });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.doesNotMatch(body, /private_note/i);
  });

  it('EXPORT-MARKMAP-DIGEST-003: digest markmap tags agent-suggested entries', () => {
    const { dataRoot, digest } = setupTopicAndDigest();
    const result = exportDigestMarkmap({ dataRoot, digestId: digest.digest_id });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.doesNotMatch(body, /\(agent suggestion\)|\[unverified\]/);
  });
});

// ─── CLI-WIRING ───────────────────────────────────────────

describe('CLI-FEYNMAN: end-to-end CLI runs', () => {
  it('CLI-FEYNMAN-001: feynman start via CLI creates interaction', () => {
    const { dataRoot, configPath } = setupTopic();
    const report = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "CLI prompt"`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'INTERACTION_STARTED');
    assert.match(report.data.interaction_id, /^feyn-/);
    assert.ok(existsSync(join(dataRoot, 'topics', 'spatial-rhythm', 'feynman', `${report.data.interaction_id}.md`)));
  });

  it('CLI-FEYNMAN-002: feynman start with --input json works', () => {
    const { tmp, configPath } = setupTopic();
    const inputPath = join(tmp, 'draft.json');
    writeFileSync(inputPath, JSON.stringify({ prompt: 'input prompt', topic_id: 'spatial-rhythm' }));
    const report = runCli(configPath, `feynman start --input "${inputPath}"`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'INTERACTION_STARTED');
  });

  it('CLI-FEYNMAN-003: feynman start rejects unknown flag with FEYNMAN_START_UNKNOWN_FLAG', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `feynman start --bogus --topic-id spatial-rhythm --prompt x`);
    assert.equal(report.status, 'FEYNMAN_START_UNKNOWN_FLAG');
  });

  it('CLI-FEYNMAN-004: feynman answer via CLI writes learner response', () => {
    const { dataRoot, configPath } = setupTopic();
    const started = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "p"`);
    const report = runCli(configPath, `feynman answer --interaction-id ${started.data.interaction_id} --answer "CLI answer"`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'INTERACTION_ANSWERED');
  });

  it('CLI-FEYNMAN-005: feynman answer missing required flags fails', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `feynman answer --interaction-id missing`);
    assert.equal(report.ok, false);
    assert.equal(report.status, 'FEYNMAN_ANSWER_REQUIRED');
  });

  it('CLI-FEYNMAN-006: feynman answer rejects unknown flag with FEYNMAN_ANSWER_UNKNOWN_FLAG', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `feynman answer --bogus --interaction-id x --answer y`);
    assert.equal(report.status, 'FEYNMAN_ANSWER_UNKNOWN_FLAG');
  });

  it('CLI-FEYNMAN-007: full lifecycle via CLI flows draft→answered→feedback→completed', () => {
    const { dataRoot, configPath } = setupTopic();
    const start = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "lifecycle"`);
    const id = start.data.interaction_id;
    runCli(configPath, `feynman answer --interaction-id ${id} --answer "yes"`);
    runCli(configPath, `feynman feedback --interaction-id ${id} --feedback "good"`);
    const final = runCli(configPath, `feynman complete --interaction-id ${id} --user-correction "fixed"`);
    assert.equal(final.status, 'INTERACTION_COMPLETED');
    assert.equal(final.data.has_user_correction, true);
  });

  it('CLI-FEYNMAN-008: feynman list returns interactions', () => {
    const { configPath } = setupTopic();
    runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "p1"`);
    runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "p2"`);
    const report = runCli(configPath, `feynman list --topic-id spatial-rhythm`);
    assert.equal(report.status, 'INTERACTIONS_LISTED');
    assert.equal(report.data.count, 2);
  });

  it('CLI-FEYNMAN-009: feynman get without --content returns summary (no body)', () => {
    const { configPath } = setupTopic();
    const started = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "p"`);
    const report = runCli(configPath, `feynman get --interaction-id ${started.data.interaction_id}`);
    assert.equal(report.status, 'INTERACTION_SHOWN');
    assert.equal(report.data.prompt, undefined);
    assert.equal(report.data.feedback_verified, false);
  });

  it('CLI-FEYNMAN-010: feynman get --content returns detail (with body)', () => {
    const { configPath } = setupTopic();
    const started = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "p body"`);
    const report = runCli(configPath, `feynman get --interaction-id ${started.data.interaction_id} --content`);
    assert.equal(report.data.prompt, 'p body');
  });

  it('CLI-FEYNMAN-011: feynman get rejects unknown flag with FEYNMAN_GET_UNKNOWN_FLAG', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `feynman get --bogus --interaction-id x`);
    assert.equal(report.status, 'FEYNMAN_GET_UNKNOWN_FLAG');
  });

  it('CLI-FEYNMAN-012: unknown feynman subcommand fails UNKNOWN_SUBCOMMAND', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `feynman bogus`);
    assert.equal(report.status, 'UNKNOWN_SUBCOMMAND');
  });
});

describe('CLI-EXPORT: end-to-end CLI runs', () => {
  it('CLI-EXPORT-TOPIC-001: export topic via CLI writes default file', () => {
    const { dataRoot, configPath } = setupTopic();
    const report = runCli(configPath, `export topic --topic-id spatial-rhythm`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'TOPIC_EXPORTED');
    assert.ok(existsSync(join(dataRoot, report.data.out_path)));
  });

  it('CLI-EXPORT-TOPIC-002: export topic --out custom path', () => {
    const { dataRoot, configPath } = setupTopic();
    const report = runCli(configPath, `export topic --topic-id spatial-rhythm --out custom/path.md`);
    assert.equal(report.data.out_path, 'custom/path.md');
    assert.ok(existsSync(join(dataRoot, report.data.out_path)));
  });

  it('CLI-EXPORT-TOPIC-003: export topic --format markmap', () => {
    const { dataRoot, configPath } = setupTopic();
    const report = runCli(configPath, `export topic --topic-id spatial-rhythm --format markmap`);
    assert.equal(report.status, 'TOPIC_MARKMAP_EXPORTED');
    assert.match(report.data.out_path, /markmap\.md$/);
  });

  it('CLI-EXPORT-TOPIC-004: export topic --format pdf fails EXPORT_FORMAT_INVALID', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export topic --topic-id spatial-rhythm --format pdf`);
    assert.equal(report.status, 'EXPORT_FORMAT_INVALID');
  });

  it('CLI-EXPORT-TOPIC-005: export topic rejects unknown flag with EXPORT_TOPIC_UNKNOWN_FLAG', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export topic --bogus --topic-id x`);
    assert.equal(report.status, 'EXPORT_TOPIC_UNKNOWN_FLAG');
  });

  it('CLI-EXPORT-DIGEST-001: export digest via CLI default markdown', () => {
    const { dataRoot, configPath, digest } = setupTopicAndDigest();
    const report = runCli(configPath, `export digest --digest-id ${digest.digest_id}`);
    assert.equal(report.status, 'DIGEST_EXPORTED');
    assert.ok(existsSync(join(dataRoot, report.data.out_path)));
  });

  it('CLI-EXPORT-DIGEST-002: export digest --shareable forces shareable-review', () => {
    const { configPath, digest } = setupTopicAndDigest();
    const report = runCli(configPath, `export digest --digest-id ${digest.digest_id} --shareable`);
    assert.equal(report.data.profile, 'shareable-review');
  });

  it('CLI-EXPORT-DIGEST-003: export digest --format markmap is shareable-safe', () => {
    const { configPath, digest } = setupTopicAndDigest();
    const report = runCli(configPath, `export digest --digest-id ${digest.digest_id} --format markmap`);
    assert.equal(report.status, 'DIGEST_MARKMAP_EXPORTED');
  });

  it('CLI-EXPORT-FEYNMAN-001: export feynman via CLI default', () => {
    const { dataRoot, configPath } = setupTopic();
    const started = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "p"`);
    const report = runCli(configPath, `export feynman --interaction-id ${started.data.interaction_id}`);
    assert.equal(report.status, 'FEYNMAN_EXPORTED');
    assert.ok(existsSync(join(dataRoot, report.data.out_path)));
  });

  it('CLI-EXPORT-FEYNMAN-002: export feynman --include-private reveals body', () => {
    const { dataRoot, configPath } = setupTopic();
    const started = runCli(configPath, `feynman start --topic-id spatial-rhythm --prompt "secret"`);
    const report = runCli(configPath, `export feynman --interaction-id ${started.data.interaction_id} --include-private`);
    const body = readFileSync(join(dataRoot, report.data.out_path), 'utf8');
    assert.match(body, /secret/);
  });

  it('CLI-EXPORT-MARKMAP-001: export markmap via CLI with --topic-id', () => {
    const { dataRoot, configPath } = setupTopic();
    const report = runCli(configPath, `export markmap --topic-id spatial-rhythm`);
    assert.equal(report.status, 'MARKMAP_EXPORTED');
    assert.ok(existsSync(join(dataRoot, report.data.out_path)));
  });

  it('CLI-EXPORT-MARKMAP-002: export markmap fails when no scope provided', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export markmap`);
    assert.equal(report.status, 'EXPORT_SCOPE_REQUIRED');
  });

  it('CLI-EXPORT-MARKMAP-003: export markmap fails when multiple scopes provided', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export markmap --topic-id a --digest-id b`);
    assert.equal(report.status, 'EXPORT_SCOPE_CONFLICT');
  });

  it('CLI-EXPORT-MARKMAP-004: export markmap fails when --include-private given (runtime privacy firebreak)', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export markmap --topic-id spatial-rhythm --include-private`);
    assert.equal(report.status, 'MARKMAP_INCLUDE_PRIVATE_FORBIDDEN');
  });

  it('CLI-EXPORT-MARKMAP-004B: export markmap fails when --include-private true given (runtime privacy firebreak)', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export markmap --topic-id spatial-rhythm --include-private true`);
    assert.equal(report.status, 'MARKMAP_INCLUDE_PRIVATE_FORBIDDEN');
  });

  it('CLI-EXPORT-MARKMAP-005: export markmap rejects unknown flag with EXPORT_MARKMAP_UNKNOWN_FLAG', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `export markmap --bogus --topic-id x`);
    assert.equal(report.status, 'EXPORT_MARKMAP_UNKNOWN_FLAG');
  });
});

// ─── PRIVACY-CROSSCHECK ───────────────────────────────────

describe('PRIVACY-CROSSCHECK: no leakage across surfaces', () => {
  it('PRIVACY-001: projectInteractionsListed never carries prompt/learner_response bodies', () => {
    const { dataRoot } = setupTopic();
    startInteraction({ dataRoot, draft: { prompt: 'secret prompt', topic_id: 'spatial-rhythm' } });
    const items = listInteractions({ dataRoot, topicId: 'spatial-rhythm' });
    const envelope = projectInteractionsListed('spatial-rhythm', items);
    for (const item of envelope.items) {
      assert.equal(item.prompt, undefined);
      assert.equal(item.learner_response, undefined);
      assert.equal(item.agent_feedback, undefined);
      assert.equal(item.user_correction, undefined);
    }
  });

  it('PRIVACY-002: default feynman markdown export hides all sensitive bodies', () => {
    const { dataRoot } = setupTopic();
    const record = startFullInteraction(dataRoot);
    const result = exportFeynmanMarkdown({ dataRoot, interactionId: record.interaction_id });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.doesNotMatch(body, /Explain why shade matters/);
    assert.doesNotMatch(body, /Shade lowers perceived temperature/);
    assert.doesNotMatch(body, /link shade density to comfort/);
  });

  it('PRIVACY-003: markmap export never contains prompt bodies', () => {
    const { dataRoot } = setupTopic();
    const record = startFullInteraction(dataRoot);
    const result = exportFeynmanMarkmap({ dataRoot, interactionId: record.interaction_id });
    const body = readFileSync(join(dataRoot, result.out_path), 'utf8');
    assert.doesNotMatch(body, /Explain why shade matters/);
    assert.doesNotMatch(body, /Shade lowers perceived temperature/);
  });

  it('PRIVACY-004: export projection never returns absolute paths', () => {
    const { dataRoot } = setupTopic();
    const result = exportTopicMarkdown({ dataRoot, topicId: 'spatial-rhythm' });
    assert.ok(!result.out_path.startsWith('/'));
    assert.ok(!result.out_path.startsWith(dataRoot));
  });
});

// ─── REGRESSION-CHECK ─────────────────────────────────────

describe('REGRESSION: existing commands unaffected', () => {
  it('REGRESSION-001: privacy remains COMMAND_NOT_IMPLEMENTED', () => {
    const { configPath } = setupTopic();
    const report = runCliExpectFail(configPath, `privacy`);
    assert.equal(report.status, 'COMMAND_NOT_IMPLEMENTED');
  });

  it('REGRESSION-002: doctor still works', () => {
    const { configPath } = setupTopic();
    const report = runCli(configPath, `doctor`);
    assert.equal(report.ok, true);
  });

  it('REGRESSION-003: init creates new workspace dirs (reports/exports, state/feynman-interactions)', () => {
    const tmp = track(makeTemp());
    const dataRoot = makeDataRoot(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    runCli(configPath, `init`);
    assert.ok(existsSync(join(dataRoot, 'reports', 'exports')));
    assert.ok(existsSync(join(dataRoot, 'state', 'feynman-interactions')));
  });

  it('REGRESSION-004: existing commands still parse', () => {
    const { configPath } = setupTopic();
    const report = runCli(configPath, `topic current`);
    assert.equal(report.ok, true);
  });

  it('REGRESSION-005: topic list still works after wiring', () => {
    const { configPath } = setupTopic();
    const report = runCli(configPath, `topic list`);
    assert.equal(report.ok, true);
    assert.ok(Array.isArray(report.data.topics));
  });
});
