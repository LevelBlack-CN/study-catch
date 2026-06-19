import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const CLI_PATH = resolve(import.meta.dirname, '../../src/cli.mjs');
const OSS_ROOT = resolve(import.meta.dirname, '../..');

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

function createSyntheticConfig(dataRoot, extra = {}) {
  const config = {
    version: 1,
    workspace: { data_root: dataRoot },
    runtime: { adapters: { portable_core_only: true } },
    ...extra
  };
  return config;
}

function writeSyntheticConfig(configDir, config) {
  const configPath = join(configDir, 'study-catch.config.local.yaml');
  writeFileSync(configPath, stringifyYaml(config), 'utf8');
  return configPath;
}

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'study-catch-test-'));
}

describe('Runtime Bootstrap Tests', () => {
  describe('BOOT-001: --help', () => {
    it('exits 0 and includes StudyCatch', () => {
      const r = runCli(['--help']);
      assert.equal(r.exitCode, 0);
      assert.ok(r.stdout.includes('StudyCatch'));
    });
  });

  describe('BOOT-002: --version', () => {
    it('exits 0 and equals 0.1.1', () => {
      const r = runCli(['--version']);
      assert.equal(r.exitCode, 0);
      assert.equal(r.stdout.trim(), '0.1.1');
    });
  });

  describe('BOOT-003: doctor with explicit valid config', () => {
    it('exits 0', () => {
      const tmp = makeTempRoot();
      try {
        const config = createSyntheticConfig(tmp);
        const configPath = writeSyntheticConfig(tmp, config);
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 0);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, true);
        assert.equal(report.status, 'BOOTSTRAP_READY');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-004: doctor resolves STUDY_CATCH_CONFIG', () => {
    it('exits 0 via env', () => {
      const tmp = makeTempRoot();
      try {
        const config = createSyntheticConfig(tmp);
        const configPath = writeSyntheticConfig(tmp, config);
        const r = runCli(['doctor'], { env: { STUDY_CATCH_CONFIG: configPath } });
        assert.equal(r.exitCode, 0);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, true);
        assert.equal(report.data.config_source, 'explicit');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-005: doctor fails when config missing', () => {
    it('returns CONFIG_NOT_FOUND', () => {
      const tmp = makeTempRoot();
      try {
        const fakePath = join(tmp, 'no-such-config.yaml');
        const r = runCli(['doctor', '--config', fakePath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CONFIG_NOT_FOUND'));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-006: doctor rejects invalid YAML', () => {
    it('returns CONFIG_YAML_INVALID', () => {
      const tmp = makeTempRoot();
      try {
        const configPath = join(tmp, 'bad.yaml');
        writeFileSync(configPath, 'broken: [1, 2\n', 'utf8');
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CONFIG_YAML_INVALID'));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-007: doctor rejects missing workspace.data_root', () => {
    it('returns CONFIG_DATA_ROOT_REQUIRED', () => {
      const tmp = makeTempRoot();
      try {
        const configPath = join(tmp, 'no-dataroot.yaml');
        writeFileSync(configPath, 'version: 1\n', 'utf8');
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CONFIG_DATA_ROOT_REQUIRED'));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-008: doctor rejects unknown adapter', () => {
    it('returns CONFIG_UNKNOWN_ADAPTER', () => {
      const tmp = makeTempRoot();
      try {
        const config = createSyntheticConfig(tmp);
        config.runtime.adapters.unknown_adapter = true;
        const configPath = writeSyntheticConfig(tmp, config);
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CONFIG_UNKNOWN_ADAPTER'));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-009: doctor rejects non-boolean adapter value', () => {
    it('returns CONFIG_ADAPTER_VALUE_INVALID', () => {
      const tmp = makeTempRoot();
      try {
        const config = createSyntheticConfig(tmp);
        config.runtime.adapters.workbuddy = 'yes';
        const configPath = writeSyntheticConfig(tmp, config);
        const r = runCli(['doctor', '--config', configPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'CONFIG_ADAPTER_VALUE_INVALID'));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-010: doctor rejects data_root inside OSS Root', () => {
    it('returns DATA_ROOT_INSIDE_OSS', () => {
      const config = createSyntheticConfig(OSS_ROOT);
      const tmp = makeTempRoot();
      try {
        const configPath = writeSyntheticConfig(tmp, config);
        const r = runCli(['doctor', '--config', configPath], { cwd: OSS_ROOT });
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'DATA_ROOT_INSIDE_OSS'));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-011: doctor --out writes JSON report inside data_root', () => {
    it('creates report file', () => {
      const tmp = makeTempRoot();
      try {
        const reportDir = join(tmp, 'reports');
        mkdirSync(reportDir, { recursive: true });
        const config = createSyntheticConfig(tmp);
        const configPath = writeSyntheticConfig(tmp, config);
        const outPath = join(reportDir, 'doctor.json');
        const r = runCli(['doctor', '--config', configPath, '--out', outPath]);
        assert.equal(r.exitCode, 0);
        assert.ok(existsSync(outPath));
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, true);
        assert.ok(report.written_files.length > 0);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-012: doctor --out rejects output outside data_root', () => {
    it('returns REPORT_OUTPUT_OUTSIDE_DATA_ROOT', () => {
      const tmp1 = makeTempRoot();
      const tmp2 = makeTempRoot();
      try {
        const config = createSyntheticConfig(tmp1);
        const configPath = writeSyntheticConfig(tmp1, config);
        const outPath = join(tmp2, 'outside.json');
        const r = runCli(['doctor', '--config', configPath, '--out', outPath]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        assert.ok(report.errors.some(e => e.code === 'REPORT_OUTPUT_OUTSIDE_DATA_ROOT'));
      } finally {
        rmSync(tmp1, { recursive: true, force: true });
        rmSync(tmp2, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-013: reserved future command returns COMMAND_NOT_IMPLEMENTED', () => {
    for (const cmd of ['privacy']) {
      it(`${cmd} returns COMMAND_NOT_IMPLEMENTED`, () => {
        const r = runCli([cmd]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.status, 'COMMAND_NOT_IMPLEMENTED');
      });
    }
  });

  describe('BOOT-013b: topic/capture/tag/digest/schedule require subcommands', () => {
    for (const cmd of ['topic', 'capture', 'material', 'tag', 'digest', 'schedule']) {
      it(`${cmd} without subcommand returns CLI_PARSE_ERROR`, () => {
        const r = runCli([cmd]);
        assert.equal(r.exitCode, 1);
        const report = JSON.parse(r.stdout);
        assert.equal(report.status, 'CLI_PARSE_ERROR');
      });
    }
  });

  describe('BOOT-014: unknown command returns UNKNOWN_COMMAND', () => {
    it('returns UNKNOWN_COMMAND', () => {
      const r = runCli(['nonexistent']);
      assert.equal(r.exitCode, 1);
      const report = JSON.parse(r.stdout);
      assert.equal(report.status, 'UNKNOWN_COMMAND');
    });
  });

  describe('BOOT-015: relative data_root resolves deterministically', () => {
    it('resolves relative path', () => {
      const tmp = makeTempRoot();
      const dataDir = join(tmp, 'my-data');
      mkdirSync(dataDir, { recursive: true });
      try {
        const config = { version: 1, workspace: { data_root: './my-data' } };
        const configPath = writeSyntheticConfig(tmp, config);
        const r = runCli(['doctor', '--config', configPath], { cwd: tmp });
        assert.equal(r.exitCode, 0);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('BOOT-016: home expansion resolves deterministically', () => {
    it('resolves ~/ path', () => {
      const fakeHome = mkdtempSync(join(tmpdir(), 'study-catch-home-'));
      const dataDir = join(fakeHome, 'study-data');
      mkdirSync(dataDir, { recursive: true });
      try {
        const config = { version: 1, workspace: { data_root: '~/study-data' } };
        const configDir = mkdtempSync(join(tmpdir(), 'study-catch-cfg-'));
        const configPath = writeSyntheticConfig(configDir, config);
        const r = runCli(['doctor', '--config', configPath], { env: { HOME: fakeHome } });
        assert.equal(r.exitCode, 0);
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, true);
        rmSync(configDir, { recursive: true, force: true });
      } finally {
        rmSync(fakeHome, { recursive: true, force: true });
      }
    });
  });
});
