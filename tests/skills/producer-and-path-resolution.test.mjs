import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify as stringifyYaml } from 'yaml';

import {
  validateProducer,
  applyProducerDefaults,
  validateProducerCrossFields,
  VALID_PRODUCER,
  PRODUCER_DEFAULTS,
  PRODUCER_FIDELITY_CONSTRAINT
} from '../../src/capture/capture-body.mjs';
import { addCapture, getCapture, listCaptures, buildCaptureAddWarnings } from '../../src/capture/capture-runtime.mjs';
import { loadConfig } from '../../src/lib/config-loader.mjs';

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
  return mkdtempSync(join(tmpdir(), 'study-catch-producer-'));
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

describe('PRODUCER-AND-PATH-RESOLUTION v0.1.1', () => {
  describe('PRODUCER-UNIT: validateProducer', () => {
    it('accepts all five canonical producer values', () => {
      for (const p of VALID_PRODUCER) {
        assert.equal(validateProducer(p), p);
      }
    });

    it('rejects empty producer with CAPTURE_PRODUCER_REQUIRED', () => {
      assert.throws(() => validateProducer(''), (e) => e.code === 'CAPTURE_PRODUCER_REQUIRED');
      assert.throws(() => validateProducer(undefined), (e) => e.code === 'CAPTURE_PRODUCER_REQUIRED');
      assert.throws(() => validateProducer(null), (e) => e.code === 'CAPTURE_PRODUCER_REQUIRED');
    });

    it('rejects unknown producer value with CAPTURE_PRODUCER_INVALID', () => {
      assert.throws(() => validateProducer('ai'), (e) => e.code === 'CAPTURE_PRODUCER_INVALID');
      assert.throws(() => validateProducer('agent'), (e) => e.code === 'CAPTURE_PRODUCER_INVALID');
      assert.throws(() => validateProducer('bot-generated'), (e) => e.code === 'CAPTURE_PRODUCER_INVALID');
    });
  });

  describe('PRODUCER-UNIT: applyProducerDefaults', () => {
    it('defaults text → user when producer missing', () => {
      const { record, defaulted } = applyProducerDefaults({ input_type: 'text' });
      assert.equal(record.producer, 'user');
      assert.equal(defaulted, true);
    });

    it('defaults voice → user when producer missing', () => {
      const { record, defaulted } = applyProducerDefaults({ input_type: 'voice' });
      assert.equal(record.producer, 'user');
      assert.equal(defaulted, true);
    });

    it('defaults handwritten-photo → external-extracted when producer missing', () => {
      const { record, defaulted } = applyProducerDefaults({ input_type: 'handwritten-photo' });
      assert.equal(record.producer, 'external-extracted');
      assert.equal(defaulted, true);
    });

    it('preserves explicit producer without flagging defaulted', () => {
      const { record, defaulted } = applyProducerDefaults({ input_type: 'text', producer: 'agent-faithful' });
      assert.equal(record.producer, 'agent-faithful');
      assert.equal(defaulted, false);
    });

    it('does not invent a default when input_type is unknown', () => {
      const { record, defaulted } = applyProducerDefaults({ input_type: 'image' });
      assert.equal(record.producer, undefined);
      assert.equal(defaulted, false);
    });
  });

  describe('PRODUCER-UNIT: validateProducerCrossFields — agent-faithful', () => {
    it('accepts agent-faithful + source_fidelity transformed', () => {
      const rec = validateProducerCrossFields({
        producer: 'agent-faithful',
        source_fidelity: 'transformed',
        review_status: 'needs-review'
      });
      assert.equal(rec.review_status, 'needs-review');
    });

    it('rejects agent-faithful + source_fidelity text-original', () => {
      assert.throws(
        () => validateProducerCrossFields({
          producer: 'agent-faithful',
          source_fidelity: 'text-original',
          review_status: 'needs-review'
        }),
        (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
      );
    });

    it('rejects agent-faithful + source_fidelity generated', () => {
      assert.throws(
        () => validateProducerCrossFields({
          producer: 'agent-faithful',
          source_fidelity: 'generated',
          review_status: 'needs-review'
        }),
        (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
      );
    });

    it('coerces agent-faithful + review_status not-required to needs-review', () => {
      const rec = validateProducerCrossFields({
        producer: 'agent-faithful',
        source_fidelity: 'transformed',
        review_status: 'not-required'
      });
      assert.equal(rec.review_status, 'needs-review');
    });
  });

  describe('PRODUCER-UNIT: validateProducerCrossFields — agent-derived', () => {
    it('accepts agent-derived + source_fidelity generated', () => {
      const rec = validateProducerCrossFields({
        producer: 'agent-derived',
        source_fidelity: 'generated',
        review_status: 'needs-review'
      });
      assert.equal(rec.review_status, 'needs-review');
    });

    it('rejects agent-derived + source_fidelity text-original', () => {
      assert.throws(
        () => validateProducerCrossFields({
          producer: 'agent-derived',
          source_fidelity: 'text-original',
          review_status: 'needs-review'
        }),
        (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
      );
    });

    it('rejects agent-derived + source_fidelity transformed', () => {
      assert.throws(
        () => validateProducerCrossFields({
          producer: 'agent-derived',
          source_fidelity: 'transformed',
          review_status: 'needs-review'
        }),
        (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
      );
    });

    it('coerces agent-derived + review_status not-required to needs-review', () => {
      const rec = validateProducerCrossFields({
        producer: 'agent-derived',
        source_fidelity: 'generated',
        review_status: 'not-required'
      });
      assert.equal(rec.review_status, 'needs-review');
    });
  });

  describe('PRODUCER-UNIT: validateProducerCrossFields — agent-original', () => {
    it('accepts agent-original + source_fidelity generated', () => {
      const rec = validateProducerCrossFields({
        producer: 'agent-original',
        source_fidelity: 'generated',
        review_status: 'needs-review'
      });
      assert.equal(rec.review_status, 'needs-review');
    });

    it('rejects agent-original + source_fidelity transformed', () => {
      assert.throws(
        () => validateProducerCrossFields({
          producer: 'agent-original',
          source_fidelity: 'transformed',
          review_status: 'needs-review'
        }),
        (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
      );
    });

    it('rejects agent-original + source_fidelity text-original', () => {
      assert.throws(
        () => validateProducerCrossFields({
          producer: 'agent-original',
          source_fidelity: 'text-original',
          review_status: 'needs-review'
        }),
        (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
      );
    });

    it('coerces agent-original + review_status not-required to needs-review', () => {
      const rec = validateProducerCrossFields({
        producer: 'agent-original',
        source_fidelity: 'generated',
        review_status: 'not-required'
      });
      assert.equal(rec.review_status, 'needs-review');
    });
  });

  describe('PRODUCER-UNIT: validateProducerCrossFields — user / external-extracted', () => {
    it('passes through user + text-original untouched', () => {
      const rec = validateProducerCrossFields({
        producer: 'user',
        source_fidelity: 'text-original',
        review_status: 'not-required'
      });
      assert.deepEqual(rec, {
        producer: 'user',
        source_fidelity: 'text-original',
        review_status: 'not-required'
      });
    });

    it('passes through external-extracted + extracted-text-only untouched', () => {
      const rec = validateProducerCrossFields({
        producer: 'external-extracted',
        source_fidelity: 'extracted-text-only',
        review_status: 'needs-review'
      });
      assert.deepEqual(rec, {
        producer: 'external-extracted',
        source_fidelity: 'extracted-text-only',
        review_status: 'needs-review'
      });
    });
  });

  describe('PRODUCER-RUNTIME: addCapture writes producer and gets it back', () => {
    it('persists producer: user when explicitly provided', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'explicit producer user',
          producer: 'user'
        });
        assert.equal(capture.producer, 'user');
        const reloaded = getCapture(dataRoot, capture.capture_id);
        assert.equal(reloaded.producer, 'user');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('persists producer: agent-faithful with source_fidelity transformed and coerces review_status', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'faithful rewrite',
          producer: 'agent-faithful',
          source_fidelity: 'transformed',
          write_authorization: 'direct-user-request'
          // review_status intentionally omitted
        });
        assert.equal(capture.producer, 'agent-faithful');
        assert.equal(capture.source_fidelity, 'transformed');
        assert.equal(capture.review_status, 'needs-review');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('rejects agent-faithful with wrong source_fidelity', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        assert.throws(
          () => addCapture(dataRoot, {
            input_type: 'text',
            topic_id: '_unrouted',
            content: 'bad combo',
            producer: 'agent-faithful',
            source_fidelity: 'text-original'
          }),
          (e) => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'
        );
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('defaults missing producer to user (text) and flags __producer_defaulted', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'no producer provided'
        });
        assert.equal(capture.producer, 'user');
        assert.equal(capture.__producer_defaulted, true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('rejects unknown producer value at the runtime layer', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        assert.throws(
          () => addCapture(dataRoot, {
            input_type: 'text',
            topic_id: '_unrouted',
            content: 'bad producer',
            producer: 'robot'
          }),
          (e) => e.code === 'CAPTURE_PRODUCER_INVALID'
        );
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('PRODUCER-RUNTIME: legacy v0.1.0 captures read with in-memory producer default', () => {
    it('surfaces producer: user for legacy text capture without on-disk producer field', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData', '_unrouted', 'captures');
        mkdirSync(dataRoot, { recursive: true });
        // Simulate a v0.1.0 capture that does not have a producer field.
        const legacyId = 'cap-20260101-000000-aaaa';
        const legacyPath = join(dataRoot, `${legacyId}.md`);
        writeFileSync(legacyPath, [
          '---',
          `capture_id: ${legacyId}`,
          'captured_at: 2026-01-01T00:00:00.000Z',
          'topic_id: _unrouted',
          'source: desktop',
          'input_type: text',
          "routing_method: 'unrouted'",
          'routing_confidence: low',
          'attachment_refs: []',
          'source_fidelity: text-original',
          'review_status: not-required',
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
          'digest_refs: []',
          '---',
          '',
          'legacy body',
          ''
        ].join('\n'), 'utf8');

        const reloaded = getCapture(join(tmp, 'StudyCatchData'), legacyId);
        assert.equal(reloaded.producer, 'user', 'legacy text capture should default to producer: user');
        // Sanity: on-disk file is unchanged.
        const onDisk = readFileSync(legacyPath, 'utf8');
        assert.ok(!/^producer:/m.test(onDisk), 'on-disk record must remain without producer field');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('surfaces producer: external-extracted for legacy handwritten-photo', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData', '_unrouted', 'captures');
        mkdirSync(dataRoot, { recursive: true });
        const legacyId = 'cap-20260101-000000-bbbb';
        const legacyPath = join(dataRoot, `${legacyId}.md`);
        writeFileSync(legacyPath, [
          '---',
          `capture_id: ${legacyId}`,
          'captured_at: 2026-01-01T00:00:00.000Z',
          'topic_id: _unrouted',
          'source: desktop',
          'input_type: handwritten-photo',
          "routing_method: 'unrouted'",
          'routing_confidence: low',
          'attachment_refs: []',
          'source_fidelity: original-preserved',
          'review_status: needs-review',
          'status: raw',
          'content: legacy OCR',
          'original_extracted_text: legacy OCR',
          'corrected_text: null',
          'user_tags: []',
          'agent_suggested_tags: []',
          'system_tags: []',
          'relationship_tags: []',
          'content_type: observation',
          'visibility: private',
          'digest_refs: []',
          '---',
          '',
          'legacy OCR',
          ''
        ].join('\n'), 'utf8');

        const items = listCaptures(join(tmp, 'StudyCatchData'), '_unrouted');
        const found = items.find(c => c.capture_id === legacyId);
        assert.ok(found, 'legacy capture should be listable');
        assert.equal(found.producer, 'external-extracted',
          'legacy handwritten-photo should default to producer: external-extracted');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('PRODUCER-CLI: capture add --producer emits warning when omitted', () => {
    it('emits CAPTURE_PRODUCER_DEFAULTED warning when --producer is missing', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const configPath = writeConfig(tmp, dataRoot);

        const initR = runCli(['init', '--config', configPath]);
        assert.equal(initR.exitCode, 0);

        const topicR = runCli(['topic', 'create', '--config', configPath,
          '--title', 'Producer CLI', '--topic-id', 'producer-cli']);
        assert.equal(topicR.exitCode, 0);

        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'producer-cli',
          '--content', 'no producer flag']);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, true);
        assert.ok(Array.isArray(report.warnings) && report.warnings.length > 0,
          'CLI must surface at least one warning when --producer is omitted');
        assert.ok(report.warnings.some(w => w.code === 'CAPTURE_PRODUCER_DEFAULTED'),
          'warning list must include CAPTURE_PRODUCER_DEFAULTED');
        assert.equal(report.data.capture.producer, 'user');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('accepts --producer agent-faithful --source-fidelity transformed --review-status needs-review', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const configPath = writeConfig(tmp, dataRoot);

        const initR = runCli(['init', '--config', configPath]);
        assert.equal(initR.exitCode, 0);

        const topicR = runCli(['topic', 'create', '--config', configPath,
          '--title', 'Producer CLI Faithful', '--topic-id', 'producer-faithful']);
        assert.equal(topicR.exitCode, 0);

        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'producer-faithful',
          '--content', 'faithful rewrite',
          '--producer', 'agent-faithful',
          '--source-fidelity', 'transformed',
          '--write-authorization', 'direct-user-request',
          '--review-status', 'needs-review']);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, true);
        assert.equal(report.data.capture.producer, 'agent-faithful');
        assert.equal(report.data.capture.source_fidelity, 'transformed');
        assert.equal(report.data.capture.review_status, 'needs-review');
        assert.equal(report.data.capture.write_authorization, 'direct-user-request');
        // No defaulted warning when --producer is explicit.
        const defaulted = (report.warnings || []).find(w => w.code === 'CAPTURE_PRODUCER_DEFAULTED');
        assert.equal(defaulted, undefined);
        const authDefaulted = (report.warnings || []).find(w => w.code === 'CAPTURE_WRITE_AUTHORIZATION_DEFAULTED');
        assert.equal(authDefaulted, undefined);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('rejects --producer agent-faithful with wrong --source-fidelity at the CLI layer', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const configPath = writeConfig(tmp, dataRoot);

        runCli(['init', '--config', configPath]);
        runCli(['topic', 'create', '--config', configPath,
          '--title', 'Producer CLI Bad', '--topic-id', 'producer-bad']);

        const captureR = runCli(['capture', 'add', '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'producer-bad',
          '--content', 'mismatched combo',
          '--producer', 'agent-faithful',
          '--source-fidelity', 'text-original']);
        assert.equal(captureR.exitCode, 1);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CAPTURE_PRODUCER_FIDELITY_MISMATCH'),
          'expected fidelity mismatch error');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('PATH-RESOLUTION: relative data_root resolves against config file directory', () => {
    it('resolves a relative data_root against the config directory, not process.cwd()', () => {
      const tmp = makeTempRoot();
      try {
        const configDir = join(tmp, 'config-home');
        mkdirSync(configDir, { recursive: true });
        // Relative data_root written into the config.
        const config = {
          version: 1,
          workspace: { data_root: 'StudyCatchData' },
          runtime: { adapters: { portable_core_only: true } }
        };
        const configPath = join(configDir, 'study-catch.config.local.yaml');
        writeFileSync(configPath, stringifyYaml(config), 'utf8');

        // Create the data root next to the config so doctor passes.
        const expectedRoot = join(configDir, 'StudyCatchData');
        mkdirSync(expectedRoot, { recursive: true });

        // Invoke loadConfig with a CWD that is NOT configDir.
        const result = loadConfig({
          explicitConfigPath: configPath,
          cwd: tmpdir() // intentionally different from configDir
        });
        assert.equal(result.dataRoot, expectedRoot,
          'relative data_root must resolve against config dir, not cwd');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('same config from different CWDs resolves to the same data root', () => {
      const tmp = makeTempRoot();
      try {
        const configDir = join(tmp, 'config-home');
        mkdirSync(configDir, { recursive: true });
        const dataRoot = join(configDir, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });

        const config = {
          version: 1,
          workspace: { data_root: 'StudyCatchData' },
          runtime: { adapters: { portable_core_only: true } }
        };
        const configPath = join(configDir, 'study-catch.config.local.yaml');
        writeFileSync(configPath, stringifyYaml(config), 'utf8');

        const fromCwdA = loadConfig({ explicitConfigPath: configPath, cwd: join(tmp, 'work-a') });
        const fromCwdB = loadConfig({ explicitConfigPath: configPath, cwd: join(tmp, 'work-b') });
        assert.equal(fromCwdA.dataRoot, fromCwdB.dataRoot,
          'data root must be identical across CWDs');
        assert.equal(fromCwdA.dataRoot, dataRoot);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('absolute data_root is honored as-is regardless of CWD', () => {
      const tmp = makeTempRoot();
      try {
        const configDir = join(tmp, 'config-home');
        mkdirSync(configDir, { recursive: true });
        const dataRoot = join(tmp, 'abs-data');
        mkdirSync(dataRoot, { recursive: true });

        const config = {
          version: 1,
          workspace: { data_root: dataRoot },
          runtime: { adapters: { portable_core_only: true } }
        };
        const configPath = join(configDir, 'study-catch.config.local.yaml');
        writeFileSync(configPath, stringifyYaml(config), 'utf8');

        const result = loadConfig({ explicitConfigPath: configPath, cwd: tmpdir() });
        assert.equal(result.dataRoot, dataRoot);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('CLI honors config-relative resolution across two distinct CWDs', () => {
      const tmp = makeTempRoot();
      try {
        const configDir = join(tmp, 'config-home');
        mkdirSync(configDir, { recursive: true });
        // Pre-create the data root next to the config so doctor/init pass.
        mkdirSync(join(configDir, 'StudyCatchData'), { recursive: true });
        const config = {
          version: 1,
          workspace: { data_root: 'StudyCatchData' },
          runtime: { adapters: { portable_core_only: true } }
        };
        const configPath = join(configDir, 'study-catch.config.local.yaml');
        writeFileSync(configPath, stringifyYaml(config), 'utf8');

        // Boot from CWD-A: init + create topic.
        const cwdA = join(tmp, 'work-a');
        mkdirSync(cwdA, { recursive: true });
        const initA = runCli(['init', '--config', configPath], { cwd: cwdA });
        assert.equal(initA.exitCode, 0);

        const topicA = runCli(['topic', 'create', '--config', configPath,
          '--title', 'Cross CWD', '--topic-id', 'cross-cwd'], { cwd: cwdA });
        assert.equal(topicA.exitCode, 0);

        // From CWD-B: list topics and verify the same workspace is hit.
        const cwdB = join(tmp, 'work-b');
        mkdirSync(cwdB, { recursive: true });
        const listB = runCli(['topic', 'list', '--config', configPath], { cwd: cwdB });
        assert.equal(listB.exitCode, 0);
        const listReport = JSON.parse(listB.stdout);
        const topics = listReport?.data?.topics || [];
        assert.ok(topics.some(t => t.topic_id === 'cross-cwd'),
          'topic created from CWD-A must be visible from CWD-B');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('REVIEW-STATUS-COERCION: explicit not-required override is observable', () => {
    function readOnDiskReviewStatus(dataRoot, captureId) {
      const found = (() => {
        const unrouted = join(dataRoot, '_unrouted', 'captures', `${captureId}.md`);
        if (existsSync(unrouted)) return unrouted;
        return null;
      })();
      if (!found) return null;
      const text = readFileSync(found, 'utf8');
      const m = text.match(/^review_status:\s*(\S+)/m);
      return m ? m[1] : null;
    }

    it('agent-derived + generated + explicit not-required coerces to needs-review and flags coerced', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'derived content',
          producer: 'agent-derived',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request',
          derived_from_refs: ['capture:cap-20260619-001-aaaa'],
          review_status: 'not-required'
        });
        assert.equal(capture.producer, 'agent-derived');
        assert.equal(capture.review_status, 'needs-review',
          'final review_status must be needs-review');
        assert.equal(capture.__review_status_coerced, true,
          'runtime must flag the explicit-input coercion');
        // On-disk record must show the final needs-review value.
        const onDisk = readOnDiskReviewStatus(dataRoot, capture.capture_id);
        assert.equal(onDisk, 'needs-review');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('agent-faithful + transformed + explicit not-required coerces and flags', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'faithful rewrite',
          producer: 'agent-faithful',
          source_fidelity: 'transformed',
          write_authorization: 'direct-user-request',
          review_status: 'not-required'
        });
        assert.equal(capture.review_status, 'needs-review');
        assert.equal(capture.__review_status_coerced, true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('agent-original + generated + explicit not-required coerces and flags', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'original idea',
          producer: 'agent-original',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request',
          review_status: 'not-required'
        });
        assert.equal(capture.review_status, 'needs-review');
        assert.equal(capture.__review_status_coerced, true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('agent-* without explicit review_status defaults to needs-review but does NOT flag coerced', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'no review_status provided',
          producer: 'agent-faithful',
          source_fidelity: 'transformed',
          write_authorization: 'direct-user-request'
        });
        assert.equal(capture.review_status, 'needs-review',
          'agent-* still routes through review by default');
        assert.equal(capture.__review_status_coerced, false,
          'no coercion warning when caller did not explicitly pass not-required');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('user + explicit not-required is preserved untouched and does NOT flag coerced', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'user content',
          producer: 'user',
          review_status: 'not-required'
        });
        assert.equal(capture.review_status, 'not-required',
          'user content may legitimately skip review');
        assert.equal(capture.__review_status_coerced, false);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('REVIEW-STATUS-COERCION: CLI warnings', () => {
    function setupAndCapture(tmp, extraFlags) {
      const dataRoot = join(tmp, 'StudyCatchData');
      mkdirSync(dataRoot, { recursive: true });
      const configPath = writeConfig(tmp, dataRoot);
      const initR = runCli(['init', '--config', configPath]);
      if (initR.exitCode !== 0) throw new Error(`init failed: ${initR.stderr}`);
      const topicR = runCli(['topic', 'create', '--config', configPath,
        '--title', 'Coercion', '--topic-id', 'coercion']);
      if (topicR.exitCode !== 0) throw new Error(`topic create failed: ${topicR.stderr}`);
      const args = ['capture', 'add', '--config', configPath,
        '--input-type', 'text',
        '--topic-id', 'coercion',
        '--content', 'coercion test',
        ...extraFlags];
      return { configPath, captureR: runCli(args) };
    }

    function setupAndCaptureInput(tmp, inputPayload) {
      const dataRoot = join(tmp, 'StudyCatchData');
      mkdirSync(dataRoot, { recursive: true });
      const configPath = writeConfig(tmp, dataRoot);
      const initR = runCli(['init', '--config', configPath]);
      if (initR.exitCode !== 0) throw new Error(`init failed: ${initR.stderr}`);
      const topicR = runCli(['topic', 'create', '--config', configPath,
        '--title', 'Coercion', '--topic-id', 'coercion']);
      if (topicR.exitCode !== 0) throw new Error(`topic create failed: ${topicR.stderr}`);
      const inputPath = join(tmp, 'input.json');
      writeFileSync(inputPath, JSON.stringify(inputPayload), 'utf8');
      const args = ['capture', 'add', '--config', configPath, '--input', inputPath];
      return { configPath, captureR: runCli(args) };
    }

    it('CLI emits CAPTURE_REVIEW_STATUS_COERCED for agent-derived + explicit not-required', () => {
      const tmp = makeTempRoot();
      try {
        const { captureR } = setupAndCaptureInput(tmp, {
          input_type: 'text',
          topic_id: 'coercion',
          content: 'derived via input json',
          producer: 'agent-derived',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request',
          derived_from_refs: ['capture:cap-20260619-001-aaaa'],
          review_status: 'not-required'
        });
        assert.equal(captureR.exitCode, 0, `expected ok, got stderr=${captureR.stderr}`);
        const report = JSON.parse(captureR.stdout);
        assert.equal(report.ok, true);
        const warnings = report.warnings || [];
        const coerced = warnings.find(w => w.code === 'CAPTURE_REVIEW_STATUS_COERCED');
        assert.ok(coerced, 'expected CAPTURE_REVIEW_STATUS_COERCED warning');
        assert.equal(coerced.details.original, 'not-required');
        assert.equal(coerced.details.final, 'needs-review');
        assert.equal(coerced.details.producer, 'agent-derived');
        assert.match(coerced.details.reason, /AI-produced content requires review/);
        // Final persisted value in the data payload must be needs-review.
        assert.equal(report.data.capture.review_status, 'needs-review');
        // No internal flags leak.
        assert.equal(report.data.capture.__review_status_coerced, undefined);
        assert.equal(report.data.capture.__producer_defaulted, undefined);
        assert.equal(report.data.capture.__write_auth_defaulted, undefined);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('CLI does NOT emit CAPTURE_REVIEW_STATUS_COERCED when --review-status is omitted', () => {
      const tmp = makeTempRoot();
      try {
        const { captureR } = setupAndCapture(tmp, [
          '--producer', 'agent-faithful',
          '--source-fidelity', 'transformed',
          '--write-authorization', 'direct-user-request'
        ]);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        const warnings = report.warnings || [];
        const coerced = warnings.find(w => w.code === 'CAPTURE_REVIEW_STATUS_COERCED');
        assert.equal(coerced, undefined,
          'no coercion warning when caller did not explicitly pass not-required');
        assert.equal(report.data.capture.review_status, 'needs-review');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('CAPTURE_PRODUCER_DEFAULTED warning is unchanged when --producer is omitted', () => {
      const tmp = makeTempRoot();
      try {
        const { captureR } = setupAndCapture(tmp, []);
        assert.equal(captureR.exitCode, 0);
        const report = JSON.parse(captureR.stdout);
        const warnings = report.warnings || [];
        const defaulted = warnings.find(w => w.code === 'CAPTURE_PRODUCER_DEFAULTED');
        assert.ok(defaulted, 'CAPTURE_PRODUCER_DEFAULTED must still fire');
        const coerced = warnings.find(w => w.code === 'CAPTURE_REVIEW_STATUS_COERCED');
        assert.equal(coerced, undefined);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('buildCaptureAddWarnings can return both warnings at once (defensive structure)', () => {
      const warnings = buildCaptureAddWarnings({
        producerDefaulted: true,
        reviewStatusCoerced: true,
        producer: 'agent-faithful'
      });
      assert.equal(warnings.length, 2);
      assert.ok(warnings.some(w => w.code === 'CAPTURE_PRODUCER_DEFAULTED'));
      assert.ok(warnings.some(w => w.code === 'CAPTURE_REVIEW_STATUS_COERCED'));
      const coerced = warnings.find(w => w.code === 'CAPTURE_REVIEW_STATUS_COERCED');
      assert.equal(coerced.details.original, 'not-required');
      assert.equal(coerced.details.final, 'needs-review');
      assert.equal(coerced.details.producer, 'agent-faithful');
      assert.match(coerced.details.reason, /AI-produced content requires review/);
    });

    it('on-disk capture persists review_status: needs-review after coercion (no internal flag leaks)', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const capture = addCapture(dataRoot, {
          input_type: 'text',
          topic_id: '_unrouted',
          content: 'derived',
          producer: 'agent-derived',
          source_fidelity: 'generated',
          write_authorization: 'direct-user-request',
          derived_from_refs: ['capture:cap-20260619-001-aaaa'],
          review_status: 'not-required'
        });
        const filePath = join(dataRoot, '_unrouted', 'captures', `${capture.capture_id}.md`);
        assert.ok(existsSync(filePath), 'capture file should exist');
        const onDisk = readFileSync(filePath, 'utf8');
        assert.match(onDisk, /^review_status:\s*needs-review$/m);
        // Internal flags must NEVER be persisted to disk.
        assert.ok(!/__review_status_coerced/.test(onDisk),
          '__review_status_coerced must not leak onto disk');
        assert.ok(!/__producer_defaulted/.test(onDisk),
          '__producer_defaulted must not leak onto disk');
        assert.ok(!/__write_auth_defaulted/.test(onDisk),
          '__write_auth_defaulted must not leak onto disk');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});
