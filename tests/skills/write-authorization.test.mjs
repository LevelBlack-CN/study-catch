import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify as stringifyYaml } from 'yaml';

import {
  validateWriteAuthorization,
  applyWriteAuthorizationDefaults,
  validateDerivedFromRefs,
  validateWriteAuthorizationCrossFields,
  VALID_WRITE_AUTHORIZATION,
  WRITE_AUTHORIZATION_DEFAULT_PRODUCERS,
  WRITE_AUTHORIZATION_REQUIRED_PRODUCERS,
  DERIVED_FROM_REF_PREFIXES
} from '../../src/capture/capture-body.mjs';
import { addCapture, getCapture, listCaptures, listPendingReview, buildCaptureAddWarnings } from '../../src/capture/capture-runtime.mjs';

const CLI_PATH = resolve(import.meta.dirname, '../../src/cli.mjs');

function runCli(args, { env = {}, cwd } = {}) {
  const result = spawnSync('node', [CLI_PATH, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    cwd
  });
  return {
    exitCode: result.status,
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() ?? ''
  };
}

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'study-catch-write-auth-'));
}

function writeConfig(configDir, dataRoot) {
  const config = {
    version: 1,
    workspace: { data_root: dataRoot },
    runtime: { adapters: { portable_core_only: true } }
  };
  const configPath = join(configDir, 'study-catch.config.local.yaml');
  writeFileSync(configPath, stringifyYaml(config), 'utf8');
  return configPath;
}

function writeLegacyCapture(dir, captureId, { input_type = 'text', source_fidelity = 'text-original', review_status = 'not-required', producer = null, write_authorization = null } = {}) {
  const lines = [
    '---',
    `capture_id: ${captureId}`,
    'captured_at: 2026-01-01T00:00:00.000Z',
    'topic_id: _unrouted',
    'source: desktop',
    `input_type: ${input_type}`,
    "routing_method: 'unrouted'",
    'routing_confidence: low',
    'attachment_refs: []',
    `source_fidelity: ${source_fidelity}`,
    `review_status: ${review_status}`,
    'status: raw',
    'content: legacy body',
    'original_extracted_text: null',
    'corrected_text: null',
    'user_tags: []',
    'agent_suggested_tags: []',
    'system_tags: []',
    'relationship_tags: []',
    'content_type: observation',
    'visibility: private',
    'digest_refs: []'
  ];
  if (producer) lines.push(`producer: ${producer}`);
  if (write_authorization) lines.push(`write_authorization: ${write_authorization}`);
  lines.push('---', '', 'legacy body', '');
  const filePath = join(dir, `${captureId}.md`);
  writeFileSync(filePath, lines.join('\n'), 'utf8');
  return filePath;
}

describe('WRITE-AUTHORIZATION v0.1.1', () => {
  describe('WRITE-AUTH-UNIT: validateWriteAuthorization enum', () => {
    it('accepts direct-user-request', () => {
      assert.equal(validateWriteAuthorization('direct-user-request'), 'direct-user-request');
    });

    it('accepts explicit-user-confirmation', () => {
      assert.equal(validateWriteAuthorization('explicit-user-confirmation'), 'explicit-user-confirmation');
    });

    it('accepts legacy-unspecified ONLY with allowLegacy: true', () => {
      assert.equal(
        validateWriteAuthorization('legacy-unspecified', { allowLegacy: true }),
        'legacy-unspecified'
      );
    });

    it('rejects legacy-unspecified on new writes with CAPTURE_WRITE_AUTHORIZATION_INVALID', () => {
      assert.throws(
        () => validateWriteAuthorization('legacy-unspecified'),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_INVALID'
      );
    });

    it('rejects empty value with CAPTURE_WRITE_AUTHORIZATION_REQUIRED', () => {
      assert.throws(
        () => validateWriteAuthorization(''),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'
      );
      assert.throws(
        () => validateWriteAuthorization(undefined),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'
      );
    });

    it('rejects unknown value with CAPTURE_WRITE_AUTHORIZATION_INVALID', () => {
      assert.throws(
        () => validateWriteAuthorization('user-confirmed'),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_INVALID'
      );
      assert.throws(
        () => validateWriteAuthorization('implicit'),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_INVALID'
      );
    });

    it('exposes the three canonical values via VALID_WRITE_AUTHORIZATION', () => {
      assert.deepEqual([...VALID_WRITE_AUTHORIZATION], [
        'direct-user-request',
        'explicit-user-confirmation',
        'legacy-unspecified'
      ]);
    });
  });

  describe('WRITE-AUTH-UNIT: applyWriteAuthorizationDefaults', () => {
    it('defaults user producer to direct-user-request and flags defaulted', () => {
      const { record, defaulted } = applyWriteAuthorizationDefaults({
        producer: 'user',
        input_type: 'text'
      });
      assert.equal(record.write_authorization, 'direct-user-request');
      assert.equal(defaulted, true);
    });

    it('defaults external-extracted producer to direct-user-request and flags defaulted', () => {
      const { record, defaulted } = applyWriteAuthorizationDefaults({
        producer: 'external-extracted',
        input_type: 'handwritten-photo'
      });
      assert.equal(record.write_authorization, 'direct-user-request');
      assert.equal(defaulted, true);
    });

    it('does NOT default agent-faithful (left for cross-validation to hard-error)', () => {
      const { record, defaulted } = applyWriteAuthorizationDefaults({
        producer: 'agent-faithful',
        input_type: 'text'
      });
      assert.equal(record.write_authorization, undefined);
      assert.equal(defaulted, false);
    });

    it('does NOT default agent-derived (left for cross-validation to hard-error)', () => {
      const { record, defaulted } = applyWriteAuthorizationDefaults({
        producer: 'agent-derived',
        input_type: 'text'
      });
      assert.equal(record.write_authorization, undefined);
      assert.equal(defaulted, false);
    });

    it('does NOT default agent-original (left for cross-validation to hard-error)', () => {
      const { record, defaulted } = applyWriteAuthorizationDefaults({
        producer: 'agent-original',
        input_type: 'text'
      });
      assert.equal(record.write_authorization, undefined);
      assert.equal(defaulted, false);
    });

    it('preserves explicit write_authorization without flagging defaulted', () => {
      const { record, defaulted } = applyWriteAuthorizationDefaults({
        producer: 'user',
        input_type: 'text',
        write_authorization: 'explicit-user-confirmation'
      });
      assert.equal(record.write_authorization, 'explicit-user-confirmation');
      assert.equal(defaulted, false);
    });

    it('rejects legacy-unspecified on explicit pass-through for new writes', () => {
      assert.throws(
        () => applyWriteAuthorizationDefaults({
          producer: 'user',
          input_type: 'text',
          write_authorization: 'legacy-unspecified'
        }),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_INVALID'
      );
    });
  });

  describe('WRITE-AUTH-UNIT: validateDerivedFromRefs', () => {
    it('passes through undefined / null refs without error', () => {
      assert.equal(validateDerivedFromRefs(undefined), undefined);
      assert.equal(validateDerivedFromRefs(null), null);
    });

    it('accepts a non-empty array of valid refs', () => {
      const refs = ['capture:cap-20260619-001-aaaa', 'material:mat-20260619-001-bbbb'];
      assert.deepEqual(validateDerivedFromRefs(refs), refs);
    });

    it('rejects non-array value with CAPTURE_DERIVED_FROM_REFS_INVALID', () => {
      assert.throws(
        () => validateDerivedFromRefs('capture:cap-123'),
        (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
      );
      assert.throws(
        () => validateDerivedFromRefs({}),
        (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
      );
    });

    it('rejects array containing non-string entry', () => {
      assert.throws(
        () => validateDerivedFromRefs(['capture:cap-123', 42]),
        (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
      );
    });

    it('rejects array containing empty-string entry', () => {
      assert.throws(
        () => validateDerivedFromRefs(['capture:cap-123', '   ']),
        (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
      );
    });

    it('rejects entry without colon separator', () => {
      assert.throws(
        () => validateDerivedFromRefs(['cap-123']),
        (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
      );
    });

    it('rejects entry with unknown prefix', () => {
      assert.throws(
        () => validateDerivedFromRefs(['tag:tag-123']),
        (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
      );
    });

    it('accepts only the documented prefix set {capture, material}', () => {
      assert.deepEqual([...DERIVED_FROM_REF_PREFIXES], ['capture', 'material']);
    });
  });

  describe('WRITE-AUTH-UNIT: validateWriteAuthorizationCrossFields per-producer rules', () => {
    it('passes through user producer without enforcing write_authorization', () => {
      const rec = validateWriteAuthorizationCrossFields({ producer: 'user' });
      assert.deepEqual(rec, { producer: 'user' });
    });

    it('passes through external-extracted producer without enforcing write_authorization', () => {
      const rec = validateWriteAuthorizationCrossFields({ producer: 'external-extracted' });
      assert.deepEqual(rec, { producer: 'external-extracted' });
    });

    it('passes through empty producer', () => {
      const rec = validateWriteAuthorizationCrossFields({});
      assert.deepEqual(rec, {});
    });

    it('hard-errors CAPTURE_WRITE_AUTHORIZATION_REQUIRED for agent-faithful without authorization', () => {
      assert.throws(
        () => validateWriteAuthorizationCrossFields({ producer: 'agent-faithful' }),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'
      );
    });

    it('hard-errors CAPTURE_WRITE_AUTHORIZATION_REQUIRED for agent-original without authorization', () => {
      assert.throws(
        () => validateWriteAuthorizationCrossFields({ producer: 'agent-original' }),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'
      );
    });

    it('hard-errors CAPTURE_WRITE_AUTHORIZATION_REQUIRED for agent-derived without authorization (before refs check)', () => {
      assert.throws(
        () => validateWriteAuthorizationCrossFields({ producer: 'agent-derived' }),
        (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'
      );
    });

    it('hard-errors CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS for agent-derived with auth but no refs', () => {
      assert.throws(
        () => validateWriteAuthorizationCrossFields({
          producer: 'agent-derived',
          write_authorization: 'direct-user-request'
        }),
        (e) => e.code === 'CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS'
      );
      assert.throws(
        () => validateWriteAuthorizationCrossFields({
          producer: 'agent-derived',
          write_authorization: 'direct-user-request',
          derived_from_refs: []
        }),
        (e) => e.code === 'CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS'
      );
    });

    it('accepts agent-derived with authorization and ≥1 ref', () => {
      const rec = validateWriteAuthorizationCrossFields({
        producer: 'agent-derived',
        write_authorization: 'explicit-user-confirmation',
        derived_from_refs: ['capture:cap-123']
      });
      assert.equal(rec.write_authorization, 'explicit-user-confirmation');
    });

    it('accepts agent-faithful with authorization (no refs needed)', () => {
      const rec = validateWriteAuthorizationCrossFields({
        producer: 'agent-faithful',
        write_authorization: 'direct-user-request'
      });
      assert.equal(rec.write_authorization, 'direct-user-request');
    });

    it('accepts agent-original with authorization (no refs needed)', () => {
      const rec = validateWriteAuthorizationCrossFields({
        producer: 'agent-original',
        write_authorization: 'explicit-user-confirmation'
      });
      assert.equal(rec.write_authorization, 'explicit-user-confirmation');
    });
  });

  describe('WRITE-AUTH-RUNTIME: addCapture hard errors do not create files or waste IDs', () => {
    function captureCount(dataRoot) {
      const dir = join(dataRoot, '_unrouted', 'captures');
      if (!existsSync(dir)) return 0;
      return readdirSync(dir).filter(f => f.endsWith('.md')).length;
    }

    it('agent-faithful without write_authorization raises hard error and writes no file', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        assert.throws(
          () => addCapture(dataRoot, {
            input_type: 'text',
            topic_id: '_unrouted',
            content: 'no auth',
            producer: 'agent-faithful',
            source_fidelity: 'transformed'
          }),
          (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'
        );
        assert.equal(captureCount(dataRoot), 0,
          'no Capture file should be created when authorization is missing');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('agent-derived with auth but missing derived_from_refs raises hard error and writes no file', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        assert.throws(
          () => addCapture(dataRoot, {
            input_type: 'text',
            topic_id: '_unrouted',
            content: 'no refs',
            producer: 'agent-derived',
            source_fidelity: 'generated',
            write_authorization: 'direct-user-request'
          }),
          (e) => e.code === 'CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS'
        );
        assert.equal(captureCount(dataRoot), 0,
          'no Capture file should be created when derived_from_refs is missing');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('agent-derived with malformed refs raises hard error and writes no file', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        assert.throws(
          () => addCapture(dataRoot, {
            input_type: 'text',
            topic_id: '_unrouted',
            content: 'bad refs',
            producer: 'agent-derived',
            source_fidelity: 'generated',
            write_authorization: 'direct-user-request',
            derived_from_refs: ['unknown-prefix-123']
          }),
          (e) => e.code === 'CAPTURE_DERIVED_FROM_REFS_INVALID'
        );
        assert.equal(captureCount(dataRoot), 0);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('write_authorization: legacy-unspecified on a new write raises hard error and writes no file', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        assert.throws(
          () => addCapture(dataRoot, {
            input_type: 'text',
            topic_id: '_unrouted',
            content: 'legacy attempt',
            producer: 'user',
            write_authorization: 'legacy-unspecified'
          }),
          (e) => e.code === 'CAPTURE_WRITE_AUTHORIZATION_INVALID'
        );
        assert.equal(captureCount(dataRoot), 0);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('WRITE-AUTH-RUNTIME: addCapture happy paths persist write_authorization', () => {
    it('persists write_authorization: direct-user-request for user capture (explicit)', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'explicit user auth',
          producer: 'user',
          write_authorization: 'direct-user-request'
        });
        assert.equal(capture.write_authorization, 'direct-user-request');
        assert.equal(capture.__write_auth_defaulted, false);
        const reloaded = getCapture(dataRoot, capture.capture_id);
        assert.equal(reloaded.write_authorization, 'direct-user-request');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('persists write_authorization: explicit-user-confirmation for agent-original', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'agent original with confirmation',
          producer: 'agent-original',
          source_fidelity: 'generated',
          write_authorization: 'explicit-user-confirmation'
        });
        assert.equal(capture.write_authorization, 'explicit-user-confirmation');
        const reloaded = getCapture(dataRoot, capture.capture_id);
        assert.equal(reloaded.write_authorization, 'explicit-user-confirmation');
        assert.equal(reloaded.producer, 'agent-original');
        assert.equal(reloaded.review_status, 'needs-review');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('persists derived_from_refs alongside agent-derived write_authorization', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const refs = ['capture:cap-20260619-001-aaaa', 'material:mat-20260619-001-bbbb'];
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'derived summary',
          producer: 'agent-derived',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request',
          derived_from_refs: refs
        });
        assert.deepEqual(capture.derived_from_refs, refs);
        const reloaded = getCapture(dataRoot, capture.capture_id);
        assert.deepEqual(reloaded.derived_from_refs, refs);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('defaults write_authorization for user producer and flags __write_auth_defaulted', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'implicit user auth'
          // producer + write_authorization both omitted
        });
        assert.equal(capture.producer, 'user');
        assert.equal(capture.write_authorization, 'direct-user-request');
        assert.equal(capture.__producer_defaulted, true);
        assert.equal(capture.__write_auth_defaulted, true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('on-disk record persists write_authorization and never persists internal flags', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'on-disk check',
          producer: 'user',
          write_authorization: 'explicit-user-confirmation'
        });
        const filePath = join(dataRoot, '_unrouted', 'captures', `${capture.capture_id}.md`);
        const onDisk = readFileSync(filePath, 'utf8');
        assert.match(onDisk, /^write_authorization:\s*explicit-user-confirmation$/m);
        assert.ok(!/__write_auth_defaulted/.test(onDisk),
          '__write_auth_defaulted must not leak onto disk');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('WRITE-AUTH-LEGACY: pre-v0.1.1 captures read with legacy-unspecified in-memory', () => {
    it('surfaces write_authorization: legacy-unspecified for legacy capture without on-disk field', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData', '_unrouted', 'captures');
        mkdirSync(dataRoot, { recursive: true });
        const legacyId = 'cap-20260101-000000-cccc';
        const legacyPath = writeLegacyCapture(dataRoot, legacyId);
        const reloaded = getCapture(join(tmp, 'StudyCatchData'), legacyId);
        assert.equal(reloaded.write_authorization, 'legacy-unspecified',
          'legacy captures must surface legacy-unspecified in-memory');
        // On-disk file must NOT have been rewritten with write_authorization.
        const onDisk = readFileSync(legacyPath, 'utf8');
        assert.ok(!/^write_authorization:/m.test(onDisk),
          'on-disk legacy record must remain without write_authorization field');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('listCaptures applies the legacy read default to all listed captures', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData', '_unrouted', 'captures');
        mkdirSync(dataRoot, { recursive: true });
        writeLegacyCapture(dataRoot, 'cap-20260101-000000-dddd');
        const items = listCaptures(join(tmp, 'StudyCatchData'), '_unrouted');
        const found = items.find(c => c.capture_id === 'cap-20260101-000000-dddd');
        assert.ok(found);
        assert.equal(found.write_authorization, 'legacy-unspecified');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('legacy captures WITH on-disk write_authorization preserve it as-is', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData', '_unrouted', 'captures');
        mkdirSync(dataRoot, { recursive: true });
        const legacyId = 'cap-20260101-000000-eeee';
        writeLegacyCapture(dataRoot, legacyId, {
          write_authorization: 'direct-user-request',
          producer: 'user'
        });
        const reloaded = getCapture(join(tmp, 'StudyCatchData'), legacyId);
        assert.equal(reloaded.write_authorization, 'direct-user-request');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('WRITE-AUTH-ROUND-TRIP: write → read yields the same authorization', () => {
    it('round-trips direct-user-request', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'round-trip 1',
          producer: 'user',
          write_authorization: 'direct-user-request'
        });
        assert.equal(getCapture(dataRoot, capture.capture_id).write_authorization, 'direct-user-request');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('round-trips explicit-user-confirmation', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'round-trip 2',
          producer: 'user',
          write_authorization: 'explicit-user-confirmation'
        });
        assert.equal(getCapture(dataRoot, capture.capture_id).write_authorization, 'explicit-user-confirmation');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('WRITE-AUTH-PROJECTION: pending-review safe summary includes write_authorization', () => {
    it('safe summary exposes write_authorization alongside producer', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'safe summary',
          producer: 'agent-faithful',
          source_fidelity: 'transformed',
          write_authorization: 'direct-user-request'
        });
        const report = listPendingReview({ dataRoot, topicId: '_unrouted' });
        const item = report.items.find(c => c.capture_id === capture.capture_id);
        assert.ok(item);
        assert.equal(item.write_authorization, 'direct-user-request');
        assert.equal(item.producer, 'agent-faithful');
        // Internal flag must NOT leak via safe projection.
        assert.equal(item.__write_auth_defaulted, undefined);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('WRITE-AUTH-CLI: --write-authorization flag and warnings', () => {
    function setupWorkspace(tmp) {
      const dataRoot = join(tmp, 'StudyCatchData');
      mkdirSync(dataRoot, { recursive: true });
      const configPath = writeConfig(tmp, dataRoot);
      const initR = runCli(['init', '--config', configPath]);
      if (initR.exitCode !== 0) throw new Error(`init failed: ${initR.stderr}`);
      const topicR = runCli(['topic', 'create', '--config', configPath,
        '--title', 'Auth CLI', '--topic-id', 'auth-cli']);
      if (topicR.exitCode !== 0) throw new Error(`topic create failed: ${topicR.stderr}`);
      return { configPath, dataRoot };
    }

    it('emits CAPTURE_WRITE_AUTHORIZATION_DEFAULTED when --write-authorization is omitted (user producer)', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'auth-cli',
          '--content', 'no auth flag',
          '--producer', 'user']);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        const warnings = report.warnings || [];
        const authDefaulted = warnings.find(w => w.code === 'CAPTURE_WRITE_AUTHORIZATION_DEFAULTED');
        assert.ok(authDefaulted, 'expected CAPTURE_WRITE_AUTHORIZATION_DEFAULTED warning');
        assert.equal(authDefaulted.details.defaulted_to, 'direct-user-request');
        assert.equal(authDefaulted.details.producer, 'user');
        assert.equal(report.data.capture.write_authorization, 'direct-user-request');
        assert.equal(report.data.capture.__write_auth_defaulted, undefined);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('does NOT emit CAPTURE_WRITE_AUTHORIZATION_DEFAULTED when --write-authorization is explicit', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'auth-cli',
          '--content', 'explicit auth',
          '--producer', 'user',
          '--write-authorization', 'explicit-user-confirmation']);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        const warnings = report.warnings || [];
        const authDefaulted = warnings.find(w => w.code === 'CAPTURE_WRITE_AUTHORIZATION_DEFAULTED');
        assert.equal(authDefaulted, undefined,
          'no defaulted warning when caller supplied --write-authorization');
        assert.equal(report.data.capture.write_authorization, 'explicit-user-confirmation');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('hard-rejects --producer agent-faithful without --write-authorization', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'auth-cli',
          '--content', 'no auth for agent',
          '--producer', 'agent-faithful',
          '--source-fidelity', 'transformed']);
        assert.equal(captureR.exitCode, 1);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CAPTURE_WRITE_AUTHORIZATION_REQUIRED'),
          'expected CAPTURE_WRITE_AUTHORIZATION_REQUIRED hard error');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('hard-rejects --write-authorization legacy-unspecified on new writes', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'auth-cli',
          '--content', 'legacy attempt via cli',
          '--producer', 'user',
          '--write-authorization', 'legacy-unspecified']);
        assert.equal(captureR.exitCode, 1);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CAPTURE_WRITE_AUTHORIZATION_INVALID'),
          'expected CAPTURE_WRITE_AUTHORIZATION_INVALID hard error');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('accepts --write-authorization direct-user-request for agent-original', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'auth-cli',
          '--content', 'agent original direct',
          '--producer', 'agent-original',
          '--source-fidelity', 'generated',
          '--write-authorization', 'direct-user-request']);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, true);
        assert.equal(report.data.capture.write_authorization, 'direct-user-request');
        assert.equal(report.data.capture.producer, 'agent-original');
        assert.equal(report.data.capture.review_status, 'needs-review');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('requires derived_from_refs via --input JSON for agent-derived', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const inputPath = join(tmp, 'payload.json');
        writeFileSync(inputPath, JSON.stringify({
          input_type: 'text',
          topic_id: 'auth-cli',
          content: 'derived via input',
          producer: 'agent-derived',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request',
          derived_from_refs: ['capture:cap-20260619-001-aaaa', 'material:mat-20260619-001-bbbb']
        }), 'utf8');
        const captureR = runCli(['capture', 'add', '--config', configPath, '--input', inputPath]);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, true);
        assert.equal(report.data.capture.producer, 'agent-derived');
        assert.equal(report.data.capture.write_authorization, 'direct-user-request');
        assert.deepEqual(report.data.capture.derived_from_refs, [
          'capture:cap-20260619-001-aaaa',
          'material:mat-20260619-001-bbbb'
        ]);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('hard-rejects agent-derived via --input JSON without derived_from_refs', () => {
      const tmp = makeTempRoot();
      try {
        const { configPath } = setupWorkspace(tmp);
        const inputPath = join(tmp, 'payload.json');
        writeFileSync(inputPath, JSON.stringify({
          input_type: 'text',
          topic_id: 'auth-cli',
          content: 'derived no refs',
          producer: 'agent-derived',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request'
        }), 'utf8');
        const captureR = runCli(['capture', 'add', '--config', configPath, '--input', inputPath]);
        assert.equal(captureR.exitCode, 1);
        const report = JSON.parse(captureR.stdout);
        assert.ok(report.errors.some(e => e.code === 'CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS'),
          'expected CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS hard error');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('WRITE-AUTH-WARNINGS-HELPER: buildCaptureAddWarnings', () => {
    it('emits CAPTURE_WRITE_AUTHORIZATION_DEFAULTED with the expected payload shape', () => {
      const warnings = buildCaptureAddWarnings({
        writeAuthDefaulted: true,
        producer: 'user'
      });
      assert.equal(warnings.length, 1);
      assert.equal(warnings[0].code, 'CAPTURE_WRITE_AUTHORIZATION_DEFAULTED');
      assert.equal(warnings[0].details.defaulted_to, 'direct-user-request');
      assert.equal(warnings[0].details.producer, 'user');
    });

    it('can combine producer + write-auth + coercion warnings (defensive structure)', () => {
      const warnings = buildCaptureAddWarnings({
        producerDefaulted: true,
        writeAuthDefaulted: true,
        reviewStatusCoerced: true,
        producer: 'agent-faithful'
      });
      const codes = warnings.map(w => w.code);
      assert.ok(codes.includes('CAPTURE_PRODUCER_DEFAULTED'));
      assert.ok(codes.includes('CAPTURE_WRITE_AUTHORIZATION_DEFAULTED'));
      assert.ok(codes.includes('CAPTURE_REVIEW_STATUS_COERCED'));
    });

    it('returns no warnings when nothing defaulted/coerced', () => {
      const warnings = buildCaptureAddWarnings({});
      assert.deepEqual(warnings, []);
    });
  });

  describe('WRITE-AUTH-ORTHOGONALITY: authorization does not auto-promote review_status', () => {
    it('explicit-user-confirmation + agent-faithful + explicit not-required coerces review_status and emits BOTH warnings', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'orthogonality check',
          producer: 'agent-faithful',
          source_fidelity: 'transformed',
          write_authorization: 'explicit-user-confirmation',
          review_status: 'not-required'
        });
        // Authorization is honored as-is.
        assert.equal(capture.write_authorization, 'explicit-user-confirmation');
        // review_status was coerced to needs-review (NOT auto-promoted to confirmed).
        assert.equal(capture.review_status, 'needs-review');
        assert.equal(capture.__review_status_coerced, true);
        // No defaulted flag because authorization was explicit.
        assert.equal(capture.__write_auth_defaulted, false);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('explicit-user-confirmation + user producer does NOT change review_status', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'user confirmation',
          producer: 'user',
          write_authorization: 'explicit-user-confirmation',
          review_status: 'not-required'
        });
        assert.equal(capture.write_authorization, 'explicit-user-confirmation');
        assert.equal(capture.review_status, 'not-required',
          'user producer with explicit-user-confirmation does not change review_status');
        assert.equal(capture.__review_status_coerced, false);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});
