// tests/business/release-scan.test.mjs
// Phase 6F.1A targeted verification for the forbidden-directory coverage
// gap in scripts/release-scan.mjs.
//
// These tests spawn the scanner against synthetic /tmp roots via the
// STUDYCATCH_RELEASE_SCAN_ROOT environment variable. They never touch
// the real repo tree, never read private data, never use real learning
// content, and never touch the network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS_DIR = fileURLToPath(new URL('../../scripts/', import.meta.url));
const RELEASE_SCAN = join(SCRIPTS_DIR, 'release-scan.mjs');

function makeBaseSyntheticRoot() {
  const root = mkdtempSync(join(tmpdir(), 'sc-release-scan-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ name: 'synthetic-root', version: '0.0.0' }) + '\n'
  );
  writeFileSync(join(root, 'src', 'index.mjs'), '// synthetic\n');
  return root;
}

function runReleaseScan(root) {
  return spawnSync(process.execPath, [RELEASE_SCAN], {
    env: { ...process.env, STUDYCATCH_RELEASE_SCAN_ROOT: root },
    encoding: 'utf8'
  });
}

test('RELEASE-SCAN-FORBIDDEN-DIR-001: reports StudyCatchData/ directory as violation', () => {
  const root = makeBaseSyntheticRoot();
  mkdirSync(join(root, 'StudyCatchData'), { recursive: true });
  try {
    const result = runReleaseScan(root);
    assert.notEqual(
      result.status,
      0,
      `release-scan must exit non-zero when StudyCatchData/ exists. stdout=${result.stdout}`
    );
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(
      report.summary.forbidden_file_violations >= 1,
      `expected at least 1 forbidden-file violation, got ${report.summary.forbidden_file_violations}`
    );
    const files = report.violations.map(v => v.file);
    assert.ok(
      files.some(f => /(^|\/)StudyCatchData$/.test(f)),
      `violations must include StudyCatchData directory, got ${JSON.stringify(files)}`
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('RELEASE-SCAN-FORBIDDEN-DIR-002: reports study-catch-data/ directory as violation', () => {
  const root = makeBaseSyntheticRoot();
  mkdirSync(join(root, 'study-catch-data'), { recursive: true });
  try {
    const result = runReleaseScan(root);
    assert.notEqual(
      result.status,
      0,
      `release-scan must exit non-zero when study-catch-data/ exists. stdout=${result.stdout}`
    );
    const report = JSON.parse(result.stdout);
    const files = report.violations.map(v => v.file);
    assert.ok(
      files.some(f => /(^|\/)study-catch-data$/.test(f)),
      `violations must include study-catch-data directory, got ${JSON.stringify(files)}`
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('RELEASE-SCAN-FORBIDDEN-DIR-003: reports both forbidden directories in a single pass', () => {
  const root = makeBaseSyntheticRoot();
  mkdirSync(join(root, 'StudyCatchData'), { recursive: true });
  mkdirSync(join(root, 'study-catch-data'), { recursive: true });
  try {
    const result = runReleaseScan(root);
    assert.notEqual(result.status, 0);
    const report = JSON.parse(result.stdout);
    const dirViolations = report.violations.filter(
      v =>
        v.pattern_id === 'workspace-data-dir' ||
        v.pattern_id === 'workspace-data-dir-alt'
    );
    assert.equal(
      dirViolations.length,
      2,
      `expected 2 forbidden-directory violations, got ${dirViolations.length}: ${JSON.stringify(dirViolations)}`
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('RELEASE-SCAN-FORBIDDEN-DIR-004: reports directory but does NOT recurse into it', () => {
  // Drop a forbidden .log file *inside* StudyCatchData/. The scanner
  // must report the directory itself but must NOT recurse into it to
  // find the inner leak.log. Otherwise a single forbidden directory
  // could balloon into N violations and the traversal would also waste
  // work scanning real workspace data.
  const root = mkdtempSync(join(tmpdir(), 'sc-release-scan-'));
  try {
    mkdirSync(join(root, 'src'), { recursive: true });
    mkdirSync(join(root, 'StudyCatchData', 'deep'), { recursive: true });
    writeFileSync(join(root, 'StudyCatchData', 'deep', 'leak.log'), 'fake leak\n');
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ name: 'synthetic-root', version: '0.0.0' }) + '\n'
    );
    writeFileSync(join(root, 'src', 'index.mjs'), '// synthetic\n');

    const result = runReleaseScan(root);
    assert.notEqual(result.status, 0);
    const report = JSON.parse(result.stdout);
    const files = report.violations.map(v => v.file);
    assert.ok(
      files.some(f => /(^|\/)StudyCatchData$/.test(f)),
      `must report StudyCatchData directory itself, got ${JSON.stringify(files)}`
    );
    assert.ok(
      !files.some(f => /leak\.log$/.test(f)),
      `must NOT recurse into StudyCatchData to discover inner files, got ${JSON.stringify(files)}`
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('RELEASE-SCAN-FORBIDDEN-DIR-005: exits 0 on a clean synthetic root', () => {
  const root = makeBaseSyntheticRoot();
  try {
    const result = runReleaseScan(root);
    assert.equal(
      result.status,
      0,
      `clean root must exit 0. stdout=${result.stdout} stderr=${result.stderr}`
    );
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.summary.total_matches, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
