// Cross-validation tests for v0.1.1 audit remediation.
//
// These tests exist because two independent audits caught a class of bug the
// original FRS-010 test could not catch: doc strings that validate themselves
// ("the doc says X, so X is true"). Every assertion here MUST cross-validate
// one source against another, or invoke the actual CLI runtime.
//
// Coverage map (matches the audit remediation spec sections 3, 5, 6, 7):
//
//   AR-01  runtime illegal Feynman transition returns FEYNMAN_INVALID_TRANSITION
//   AR-02  SKILL.md records the same code
//   AR-03  SKILL.md does NOT contain the never-implemented FEYNMAN_TRANSITION_NOT_ALLOWED
//   AR-04  CLI has no `feynman abandon` subcommand
//   AR-05  SKILL.md describes abandoned as reserved / currently unreachable
//   AR-06  VALID_TRANSITIONS source has no inbound transitions to abandoned
//   AR-07  Node >= 20 prerequisite present in EN and CN README
//   AR-08  terminal AI host definition present in SKILL.md
//   AR-09  ZIP / git archive recipe documented in SKILL.md
//   AR-10  PDF / Image / OCR Host-vs-Core boundary documented in SKILL.md
//   AR-11  `请使用 StudyCatch` invocation prefix recommended in SKILL.md
//   AR-12  existing-wiki refusal recovery documented (no sudo/chmod/chown, re-ask)
//   AR-13  runtime availability / offline boundary documented
//   AR-14  .gitignore defense-in-depth: local config + StudyCatchData/

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify as stringifyYaml } from 'yaml';

const CLI_PATH = resolve(import.meta.dirname, '../../src/cli.mjs');
const OSS_ROOT = resolve(import.meta.dirname, '../..');
const SKILL_PATH = join(OSS_ROOT, 'SKILL.md');
const README_PATH = join(OSS_ROOT, 'README.md');
const README_CN_PATH = join(OSS_ROOT, 'README-CN.md');
const GITIGNORE_PATH = join(OSS_ROOT, '.gitignore');
const FEYNMAN_BODY_PATH = join(OSS_ROOT, 'src/feynman/feynman-body.mjs');
const CLI_SRC_PATH = join(OSS_ROOT, 'src/cli.mjs');

function runCli(args, { env = {} } = {}) {
  const result = spawnSync('node', [CLI_PATH, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    cwd: OSS_ROOT
  });
  return {
    exitCode: result.status,
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() ?? ''
  };
}

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'studycatch-audit-v011-'));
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

describe('AUDIT-REMEDIATION v0.1.1', () => {
  describe('AR-01/02/03: runtime + SKILL.md Feynman transition code alignment', () => {
    let tmp;
    let configPath;
    let topicId;
    let interactionId;

    function bootstrapWorkspace() {
      tmp = makeTempRoot();
      const dataRoot = join(tmp, 'StudyCatchData');
      mkdirSync(dataRoot, { recursive: true });
      configPath = writeConfig(tmp, dataRoot);

      const initR = runCli(['init', '--config', configPath]);
      assert.equal(initR.exitCode, 0);

      const topicR = runCli([
        'topic', 'create',
        '--config', configPath,
        '--title', 'Audit Remediation Feynman',
        '--topic-id', 'audit-feynman'
      ]);
      assert.equal(topicR.exitCode, 0);
      topicId = 'audit-feynman';

      const switchR = runCli([
        'topic', 'switch',
        '--config', configPath,
        '--topic-id', topicId
      ]);
      assert.equal(switchR.exitCode, 0);

      const startR = runCli([
        'feynman', 'start',
        '--config', configPath,
        '--topic-id', topicId,
        '--prompt', 'Explain audit-driven test design in your own words.'
      ]);
      assert.equal(startR.exitCode, 0);
      const startReport = JSON.parse(startR.stdout);
      interactionId = startReport?.data?.interaction_id;
      assert.ok(interactionId, 'feynman start must return an interaction_id');
    }

    it('AR-01: runtime returns FEYNMAN_INVALID_TRANSITION for an illegal transition', () => {
      bootstrapWorkspace();
      try {
        // Status is currently `draft`. Going straight to `complete` skips
        // `answer` and `feedback`, which is not in VALID_TRANSITIONS.draft.
        const r = runCli([
          'feynman', 'complete',
          '--config', configPath,
          '--interaction-id', interactionId
        ]);
        assert.equal(r.exitCode, 1, 'illegal transition must exit non-zero');
        const report = JSON.parse(r.stdout);
        assert.equal(report.ok, false);
        const code = report.errors?.[0]?.code;
        assert.equal(
          code,
          'FEYNMAN_INVALID_TRANSITION',
          `runtime must return FEYNMAN_INVALID_TRANSITION for draft → complete; got ${code}`
        );
      } finally {
        if (tmp) rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('AR-02: SKILL.md records the FEYNMAN_INVALID_TRANSITION code', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.ok(
        skill.includes('FEYNMAN_INVALID_TRANSITION'),
        'SKILL.md must reference FEYNMAN_INVALID_TRANSITION'
      );
    });

    it('AR-03: SKILL.md does NOT carry the never-implemented FEYNMAN_TRANSITION_NOT_ALLOWED', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.ok(
        !skill.includes('FEYNMAN_TRANSITION_NOT_ALLOWED'),
        'SKILL.md must not mention the non-existent FEYNMAN_TRANSITION_NOT_ALLOWED'
      );
    });
  });

  describe('AR-04: no `feynman abandon` CLI surface', () => {
    it('src/cli.mjs runFeynman handles only start/answer/feedback/complete/list/get', () => {
      const cliSrc = readFileSync(CLI_SRC_PATH, 'utf8');
      // No mention of an `abandon` subcommand wired into the feynman dispatcher.
      // (Constants referring to the reserved status in feynman-body.mjs are out of scope here.)
      const abandonSubcommandPattern = /subcommand\s*===?\s*['"]abandon['"]/;
      assert.ok(
        !abandonSubcommandPattern.test(cliSrc),
        'src/cli.mjs must not wire `abandon` as a feynman subcommand'
      );
      // Also assert the CLI help surface does not list abandon for feynman.
      const r = runCli(['feynman', '--help']);
      assert.equal(r.exitCode, 0);
      assert.ok(
        !/\babandon\b/.test(r.stdout),
        '`feynman --help` output must not list an abandon subcommand'
      );
    });

    it('attempting `feynman abandon` at the CLI fails (no silent success)', () => {
      // We do not need a real workspace for this — the dispatcher must reject
      // an unknown subcommand before touching state. Use a tmp config to be safe.
      const tmp = makeTempRoot();
      try {
        const dataRoot = join(tmp, 'StudyCatchData');
        mkdirSync(dataRoot, { recursive: true });
        const configPath = writeConfig(tmp, dataRoot);
        const initR = runCli(['init', '--config', configPath]);
        assert.equal(initR.exitCode, 0);

        const r = runCli([
          'feynman', 'abandon',
          '--config', configPath,
          '--interaction-id', 'does-not-matter'
        ]);
        assert.notEqual(r.exitCode, 0, '`feynman abandon` must not succeed');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe('AR-05/06: abandoned is reserved, currently unreachable', () => {
    it('AR-05: SKILL.md describes abandoned as reserved and currently unreachable', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.ok(/reserved/.test(skill), 'SKILL.md must call abandoned reserved');
      assert.ok(/unreachable/.test(skill), 'SKILL.md must mark abandoned currently unreachable');
    });

    it('AR-06: VALID_TRANSITIONS in feynman-body.mjs has no inbound transitions to abandoned', () => {
      const src = readFileSync(FEYNMAN_BODY_PATH, 'utf8');
      // Re-affirm the four forward-only transitions exist and `abandoned: []`.
      assert.match(src, /draft:\s*\['answered'\]/);
      assert.match(src, /answered:\s*\['feedback'\]/);
      assert.match(src, /feedback:\s*\['completed'\]/);
      assert.match(src, /completed:\s*\[\]/);
      assert.match(src, /abandoned:\s*\[\]/);
      // And NO state lists `abandoned` as a target.
      const transitionsBlock = src.match(/VALID_TRANSITIONS\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\);/);
      assert.ok(transitionsBlock, 'VALID_TRANSITIONS block must be present');
      // For every state, its allowed-targets list must not contain 'abandoned'.
      const lines = transitionsBlock[1].split('\n').map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        if (line.startsWith('//') || !line.includes(':')) continue;
        const match = line.match(/^([a-z]+):\s*\[([^\]]*)\]/);
        if (!match) continue;
        const [, fromState, targetsRaw] = match;
        const targets = targetsRaw.split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean);
        assert.ok(
          !targets.includes('abandoned'),
          `${fromState} must not list abandoned as a transition target; got ${targets.join(', ')}`
        );
      }
    });
  });

  describe('AR-07: Node >= 20 prerequisite in both READMEs', () => {
    it('README.md surfaces Node >= 20 in the prerequisites section', () => {
      const readme = readFileSync(README_PATH, 'utf8');
      assert.match(readme, /## Prerequisites/);
      assert.match(readme, /Node\.js\s*≥\s*20/);
    });

    it('README-CN.md surfaces Node >= 20 in the install section', () => {
      const cn = readFileSync(README_CN_PATH, 'utf8');
      assert.match(cn, /Node\.js\s*≥\s*20/);
      assert.match(cn, /MINIMUM_NODE_MAJOR/);
    });
  });

  describe('AR-08: terminal AI host definition in SKILL.md', () => {
    it('documents terminal AI host with WorkBuddy / Claude Code CLI / Codex examples', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.match(skill, /terminal AI host/i);
      for (const host of ['WorkBuddy', 'Claude Code CLI', 'Codex']) {
        assert.ok(
          skill.includes(host),
          `SKILL.md must mention ${host} as a terminal AI host example`
        );
      }
      assert.ok(
        /does\s+(\*\*)?not(\*\*)?\s+distribute\s+(its\s+own\s+)?a\s+host/i.test(skill),
        'SKILL.md must state StudyCatch does not distribute its own host'
      );
    });
  });

  describe('AR-09: ZIP / git archive recipe documented', () => {
    it('SKILL.md includes a git archive --format=zip example', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.match(skill, /git archive --format=zip/);
      assert.match(skill, /study-catch\.zip/);
    });
  });

  describe('AR-10: PDF / Image / OCR Host-vs-Core boundary', () => {
    it('SKILL.md documents that the Core archives Markdown/YAML only', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.match(skill, /PDF \/ Image \/ OCR Host-vs-Core boundary/);
      assert.match(skill, /Markdown and YAML only/i);
      // The boundary must explicitly say the Host is responsible for OCR.
      assert.match(skill, /Host responsibility/);
      assert.match(skill, /\bOCR\b/);
    });
  });

  describe('AR-11: invocation prefix `请使用 StudyCatch` is recommended', () => {
    it('SKILL.md recommends leading StudyCatch-bound requests with `请使用 StudyCatch`', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.match(
        skill,
        /Why the explicit `请使用 StudyCatch` prefix is recommended/
      );
    });
  });

  describe('AR-12: existing-wiki refusal recovery', () => {
    it('SKILL.md forbids sudo/chmod/chown and silent directory swap on refusal', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.match(skill, /Existing-wiki refusal recovery/);
      assert.match(skill, /\bsudo\b/);
      assert.match(skill, /\bchmod\b/);
      assert.match(skill, /\bchown\b/);
      // And the recovery path must require re-asking the user.
      assert.match(skill, /re-asks? the user/);
    });
  });

  describe('AR-13: runtime availability / offline boundary', () => {
    it('SKILL.md documents offline queue / retry / replay absence', () => {
      const skill = readFileSync(SKILL_PATH, 'utf8');
      assert.match(skill, /Offline boundary/);
      // SKILL.md says "does not provide an offline task queue, retry, replay, or
      // idempotency layer." Match the substantive content, not the surrounding verb.
      assert.match(skill, /offline task queue/i);
      assert.match(skill, /retry,? replay/i);
    });

    it('README.md surfaces runtime availability', () => {
      const readme = readFileSync(README_PATH, 'utf8');
      assert.match(readme, /Runtime availability/);
      assert.match(readme, /offline/i);
    });
  });

  describe('AR-14: .gitignore defense-in-depth', () => {
    it('local config + StudyCatchData/ are both gitignored', () => {
      const gi = readFileSync(GITIGNORE_PATH, 'utf8');
      // *.local.yaml already covers study-catch.config.local.yaml, but spec
      // requires an explicit defense-in-depth entry as well so a future
      // maintainer cannot break the glob without breaking the explicit line.
      assert.match(gi, /^study-catch\.config\.local\.yaml$/m);
      assert.match(gi, /^StudyCatchData\/$/m);
    });
  });
});
