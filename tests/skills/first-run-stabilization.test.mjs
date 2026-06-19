import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, chmodSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify as stringifyYaml } from 'yaml';

const CLI_PATH = resolve(import.meta.dirname, '../../src/cli.mjs');
const OSS_ROOT = resolve(import.meta.dirname, '../..');
const SKILL_PATH = join(OSS_ROOT, 'SKILL.md');
const README_PATH = join(OSS_ROOT, 'README.md');

function runCli(args, { env = {}, cwd } = {}) {
  const result = spawnSync('node', [CLI_PATH, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    cwd: cwd ?? OSS_ROOT
  });
  return {
    exitCode: result.status,
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() ?? ''
  };
}

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'study-catch-v011-'));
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

describe('FIRST-RUN-STABILIZATION v0.1.1', () => {
  describe('FRS-001: version is 0.1.1', () => {
    it('returns 0.1.1 from --version', () => {
      const r = runCli(['--version']);
      assert.equal(r.exitCode, 0);
      assert.equal(r.stdout.trim(), '0.1.1');
    });
  });

  describe('FRS-002: digest export does NOT exist', () => {
    it('rejects `digest export` as UNKNOWN_SUBCOMMAND', () => {
      const r = runCli(['digest', 'export', '--digest-id', 'x']);
      assert.equal(r.exitCode, 1);
      const report = JSON.parse(r.stdout);
      assert.equal(report.ok, false);
      assert.ok(
        ['UNKNOWN_SUBCOMMAND', 'COMMAND_NOT_IMPLEMENTED', 'CLI_PARSE_ERROR'].includes(report.status),
        `expected subcommand rejection, got ${report.status}`
      );
    });
  });

  describe('FRS-003: markmap export (reversed) does NOT exist', () => {
    it('rejects top-level `markmap` as UNKNOWN_COMMAND', () => {
      const r = runCli(['markmap', 'export', '--topic-id', 'x']);
      assert.equal(r.exitCode, 1);
      const report = JSON.parse(r.stdout);
      assert.equal(report.ok, false);
      assert.ok(
        ['UNKNOWN_COMMAND', 'COMMAND_NOT_IMPLEMENTED', 'CLI_PARSE_ERROR'].includes(report.status),
        `expected command rejection, got ${report.status}`
      );
    });
  });

  describe('FRS-004: digest render IS documented and parses', () => {
    it('digest render --help exits 0', () => {
      const r = runCli(['digest', 'render', '--help']);
      assert.equal(r.exitCode, 0);
    });
  });

  describe('FRS-005: export markmap IS documented and parses', () => {
    it('export markmap --help exits 0', () => {
      const r = runCli(['export', 'markmap', '--help']);
      assert.equal(r.exitCode, 0);
    });
  });

  describe('FRS-006: DATA_ROOT_NOT_FOUND vs DATA_ROOT_NOT_WRITABLE are distinct', () => {
    it('returns DATA_ROOT_NOT_FOUND when path missing', () => {
      const tmp = makeTempRoot();
      try {
        const missingRoot = join(tmp, 'does-not-exist');
        const configPath = writeConfig(tmp, missingRoot);
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(
          report.errors.some(e => e.code === 'DATA_ROOT_NOT_FOUND'),
          `expected DATA_ROOT_NOT_FOUND, got ${JSON.stringify(report.errors)}`
        );
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('returns DATA_ROOT_NOT_WRITABLE when directory exists but is read-only', () => {
      if (process.platform === 'win32') {
        // chmod semantics differ on Windows; skip on Windows CI.
        return;
      }
      if (process.getuid && process.getuid() === 0) {
        // root bypasses permission bits; skip when running as root.
        return;
      }
      const tmp = makeTempRoot();
      try {
        const readOnlyRoot = join(tmp, 'readonly-root');
        mkdirSync(readOnlyRoot, { recursive: true });
        chmodSync(readOnlyRoot, 0o555);
        const configPath = writeConfig(tmp, readOnlyRoot);
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(
          report.errors.some(e => e.code === 'DATA_ROOT_NOT_WRITABLE'),
          `expected DATA_ROOT_NOT_WRITABLE, got ${JSON.stringify(report.errors)}`
        );
        assert.ok(
          report.errors.some(e => e.code === 'DATA_ROOT_NOT_WRITABLE' && e.message && e.message.includes('writable workspace')),
          'recovery hint should mention writable workspace'
        );
      } finally {
        chmodSync(join(tmp, 'readonly-root'), 0o755);
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('FRS-007: no silent /tmp fallback when confirmed path is missing', () => {
    it('does not create files under /tmp/studycatch-* on its own', () => {
      const tmp = makeTempRoot();
      try {
        const missingRoot = join(tmp, 'no-such-dir');
        const configPath = writeConfig(tmp, missingRoot);
        const beforeTmp = execSync('ls -d /tmp/studycatch-* 2>/dev/null || true', { encoding: 'utf8' }).trim();
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const afterTmp = execSync('ls -d /tmp/studycatch-* 2>/dev/null || true', { encoding: 'utf8' }).trim();
        assert.equal(afterTmp, beforeTmp, 'Core must not silently create /tmp/studycatch-* fallbacks');
        assert.ok(!existsSync(missingRoot), 'Core must not silently create the missing directory');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('FRS-008: repo-local runtime works without global npm link', () => {
    it('can invoke cli.mjs directly via node', () => {
      const r = runCli(['--help']);
      assert.equal(r.exitCode, 0);
      assert.ok(r.stdout.includes('StudyCatch'));
    });
  });

  describe('FRS-009: clean install flow (init → doctor → topic → capture → confirm)', () => {
    it('completes the full synthetic lifecycle from a fresh data root', () => {
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const configPath = writeConfig(tmp, dataRoot);

        const initR = runCli(['init', '--config', configPath]);
        assert.equal(initR.exitCode, 0);

        const doctorR = runCli(['doctor', '--config', configPath]);
        assert.equal(doctorR.exitCode, 0);
        const doctorReport = JSON.parse(doctorR.stdout);
        assert.equal(doctorReport.status, 'BOOTSTRAP_READY');

        const topicR = runCli([
          'topic', 'create',
          '--config', configPath,
          '--title', 'FIRST_RUN Smoke',
          '--topic-id', 'first-run-smoke'
        ]);
        assert.equal(topicR.exitCode, 0);

        const switchR = runCli([
          'topic', 'switch',
          '--config', configPath,
          '--topic-id', 'first-run-smoke'
        ]);
        assert.equal(switchR.exitCode, 0);

        const captureR = runCli([
          'capture', 'add',
          '--config', configPath,
          '--input-type', 'text',
          '--topic-id', 'first-run-smoke',
          '--content', 'FIRST_RUN synthetic capture.',
          // The synthetic body is generated by the Host itself; the Host MUST
          // pass producer / source_fidelity / write_authorization / review_status
          // explicitly rather than rely on the user/direct-user-request default.
          '--producer', 'agent-original',
          '--source-fidelity', 'generated',
          '--write-authorization', 'direct-user-request',
          '--review-status', 'needs-review'
        ]);
        assert.equal(captureR.exitCode, 0);
        const captureReport = JSON.parse(captureR.stdout);
        const captureId = captureReport?.data?.capture?.capture_id;
        assert.ok(captureId, 'capture add must return an id');

        // FIRST_RUN synthetic body is agent-generated; provenance must be explicit.
        assert.equal(captureReport.data.capture.producer, 'agent-original',
          'FIRST_RUN synthetic capture must declare producer=agent-original');
        assert.equal(captureReport.data.capture.source_fidelity, 'generated',
          'FIRST_RUN synthetic capture must declare source_fidelity=generated');
        assert.equal(captureReport.data.capture.write_authorization, 'direct-user-request',
          'FIRST_RUN synthetic capture must declare write_authorization=direct-user-request');
        assert.equal(captureReport.data.capture.review_status, 'needs-review',
          'FIRST_RUN synthetic capture must declare review_status=needs-review');

        // Explicit fields must NOT trigger compatibility-default warnings.
        const warnings = captureReport.warnings || [];
        assert.ok(!warnings.find(w => w.code === 'CAPTURE_PRODUCER_DEFAULTED'),
          `FIRST_RUN synthetic must not emit CAPTURE_PRODUCER_DEFAULTED; got ${JSON.stringify(warnings)}`);
        assert.ok(!warnings.find(w => w.code === 'CAPTURE_WRITE_AUTHORIZATION_DEFAULTED'),
          `FIRST_RUN synthetic must not emit CAPTURE_WRITE_AUTHORIZATION_DEFAULTED; got ${JSON.stringify(warnings)}`);

        // On-disk frontmatter must match the explicit declarations.
        // Capture files are sharded under topics/<id>/captures/YYYY/MM/<capture-id>.md.
        const capturesRoot = join(dataRoot, 'topics', 'first-run-smoke', 'captures');
        const found = readdirSync(capturesRoot, { recursive: true })
          .map(rel => join(capturesRoot, rel.toString()))
          .find(p => p.endsWith(`${captureId}.md`));
        assert.ok(found, `capture file for ${captureId} must exist under ${capturesRoot}`);
        const onDisk = readFileSync(found, 'utf8');
        assert.match(onDisk, /^producer:\s*agent-original$/m);
        assert.match(onDisk, /^source_fidelity:\s*generated$/m);
        assert.match(onDisk, /^write_authorization:\s*direct-user-request$/m);
        assert.match(onDisk, /^review_status:\s*needs-review$/m);

        const listR = runCli([
          'capture', 'list',
          '--config', configPath,
          '--topic-id', 'first-run-smoke'
        ]);
        assert.equal(listR.exitCode, 0);

        const pendingR = runCli([
          'capture', 'pending-review',
          '--config', configPath
        ]);
        assert.equal(pendingR.exitCode, 0);

        const confirmR = runCli([
          'capture', 'confirm',
          '--config', configPath,
          captureId
        ]);
        assert.equal(confirmR.exitCode, 0);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('FRS-010: SKILL.md contract alignment', () => {
    const skillText = readFileSync(SKILL_PATH, 'utf8');

    it('documents digest render and explicitly negates digest export', () => {
      assert.ok(skillText.includes('digest render'), 'SKILL.md must mention digest render');
      assert.ok(skillText.includes('no `digest export`'), 'SKILL.md must explicitly negate `digest export`');
    });

    it('documents export markmap and explicitly negates markmap export', () => {
      assert.ok(skillText.includes('export markmap'), 'SKILL.md must mention export markmap');
      assert.ok(skillText.includes('no `markmap export`'), 'SKILL.md must explicitly negate `markmap export`');
    });

    it('documents the FIRST_RUN protocol', () => {
      assert.ok(skillText.includes('## FIRST_RUN protocol'), 'FIRST_RUN header missing');
      assert.ok(skillText.includes('Identify the AI Host'), 'step 1 missing');
      assert.ok(skillText.includes('Synthetic verification round'), 'step 8 missing');
      assert.ok(skillText.includes('`/tmp` rule'), '/tmp rule section missing');
    });

    it('documents the standard Digest section keys', () => {
      for (const key of ['observations', 'hypotheses', 'questions', 'agent_suggestions', 'next_actions', 'private_notes']) {
        assert.ok(skillText.includes(key), `SKILL.md must mention section key ${key}`);
      }
    });

    it('documents the Feynman state machine and matches the runtime error code', () => {
      assert.ok(skillText.includes('draft') && skillText.includes('answered'));
      assert.ok(skillText.includes('feedback') && skillText.includes('completed'));
      // abandoned must be described as reserved/unreachable, not as an active terminal state.
      assert.ok(skillText.includes('abandoned'));
      assert.ok(/reserved/.test(skillText), 'SKILL.md must describe abandoned as reserved');
      assert.ok(/unreachable/.test(skillText), 'SKILL.md must mark abandoned as currently unreachable in v0.1.1');
      // The runtime error code is FEYNMAN_INVALID_TRANSITION — the SKILL.md MUST use that code and
      // MUST NOT use the previously-documented-but-never-implemented FEYNMAN_TRANSITION_NOT_ALLOWED.
      assert.ok(skillText.includes('FEYNMAN_INVALID_TRANSITION'));
      assert.ok(!skillText.includes('FEYNMAN_TRANSITION_NOT_ALLOWED'),
        'SKILL.md must not mention the non-existent FEYNMAN_TRANSITION_NOT_ALLOWED code');
    });

    it('documents installation sources (GitHub URL and ZIP)', () => {
      assert.ok(skillText.includes('## Installation sources'));
      assert.ok(skillText.includes('GitHub URL'));
      assert.ok(skillText.includes('ZIP'));
      assert.ok(skillText.includes('Runtime report format'));
    });

    it('documents host guide and offline boundary', () => {
      assert.ok(skillText.includes('## Host guide'));
      assert.ok(skillText.includes('WorkBuddy'));
      assert.ok(skillText.includes('Offline boundary'));
    });
  });

  describe('FRS-011: README install contract present', () => {
    const readmeText = readFileSync(README_PATH, 'utf8');

    it('documents the Installation for AI hosts section', () => {
      assert.match(readmeText, /## Installation for AI hosts/);
      assert.match(readmeText, /From GitHub URL/);
      assert.match(readmeText, /From ZIP/);
      assert.match(readmeText, /FIRST_RUN/);
      assert.match(readmeText, /Runtime report/);
    });
  });

  describe('FRS-012: Feynman transitions match code contract', () => {
    it('matches VALID_TRANSITIONS in src/feynman/feynman-body.mjs', () => {
      const feynmanSrc = readFileSync(join(OSS_ROOT, 'src/feynman/feynman-body.mjs'), 'utf8');
      assert.match(feynmanSrc, /draft:\s*\['answered'\]/);
      assert.match(feynmanSrc, /answered:\s*\['feedback'\]/);
      assert.match(feynmanSrc, /feedback:\s*\['completed'\]/);
      assert.match(feynmanSrc, /completed:\s*\[\]/);
      assert.match(feynmanSrc, /abandoned:\s*\[\]/);
    });
  });

  describe('FRS-013: Digest section keys match code contract', () => {
    it('matches STANDARD_SECTION_KEYS in src/digest/digest-body.mjs', () => {
      const digestSrc = readFileSync(join(OSS_ROOT, 'src/digest/digest-body.mjs'), 'utf8');
      for (const key of ['observations', 'hypotheses', 'questions', 'agent_suggestions', 'next_actions', 'private_notes']) {
        assert.match(digestSrc, new RegExp(`'${key}'`), `digest-body.mjs must declare ${key}`);
      }
    });
  });
});
